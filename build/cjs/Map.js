"use strict";

Object.defineProperty(exports, "__esModule", {
  value: true
});
exports.default = exports.MapGL = void 0;
var _maplibreGl = require("maplibre-gl");
require("maplibre-gl/dist/maplibre-gl.css");
var _controlsLocale = _interopRequireDefault(require("./controls/controlsLocale.js"));
var _controlTypes = _interopRequireDefault(require("./controls/controlTypes.js"));
var _MultiTouch = _interopRequireDefault(require("./controls/MultiTouch.js"));
var _Layer = _interopRequireDefault(require("./layers/Layer.js"));
var _layerTypes = _interopRequireDefault(require("./layers/layerTypes.js"));
var _Label = _interopRequireDefault(require("./ui/Label.js"));
var _Popup = _interopRequireDefault(require("./ui/Popup.js"));
var _core = require("./utils/core.js");
var _geometry = require("./utils/geometry.js");
var _glyphs = require("./utils/glyphs.js");
var _images = require("./utils/images.js");
var _layers = require("./utils/layers.js");
var _rtlText = require("./utils/rtlText.js");
var _style = require("./utils/style.js");
var _sync = _interopRequireDefault(require("./utils/sync.js"));
require("./Map.css");
function _interopRequireDefault(e) { return e && e.__esModule ? e : { default: e }; }
function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), !0).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: !0, configurable: !0, writable: !0 }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r || "default"); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
const renderedClass = 'dhis2-map-rendered';
const RENDER_TIMEOUT_DURATION = 500;
const OVERLAY_SELECTORS = ['.spider-leg-container', '.dhis2-donut-marker'];
class MapGL extends _maplibreGl.Evented {
  // Returns true if the layer type is supported
  static hasLayerSupport(type) {
    return !!_layerTypes.default[type];
  }

  // Returns true if the control type is supported
  static hasControlSupport(type) {
    return !!_controlTypes.default[type];
  }
  constructor(el, options = {}) {
    super();
    _defineProperty(this, "onLoad", () => {
      this.fire('ready', this);
    });
    _defineProperty(this, "onClick", evt => {
      const eventObj = this._createClickEvent(evt);
      const {
        feature
      } = eventObj;
      if (feature) {
        const layer = this.getLayerFromId(feature.layer.id);
        if (layer) {
          layer.onClick(eventObj);
        }
      }
      this.fire('click', eventObj);
    });
    _defineProperty(this, "onContextMenu", evt => {
      const eventObj = this._createClickEvent(evt);
      if (eventObj.feature) {
        const layer = this.getLayerFromId(eventObj.feature.layer.id);
        layer.fire('contextmenu', eventObj);
      } else {
        this.fire('contextmenu', eventObj);
      }
    });
    _defineProperty(this, "onMouseMove", evt => {
      this._pointer = {
        point: evt.point,
        originalEvent: evt.originalEvent
      };
      if (!this._mouseMoveEnabled) {
        return;
      }
      const feature = this.getEventFeature(evt);
      const hoverTarget = feature ? this._resolveHoverTarget(evt, feature) : null;
      if (!feature) {
        this._hideLabelUnlessOverOverlay(evt);
      }
      this._updateHoveredLayer(hoverTarget, feature);
      this.getMapGL().getCanvas().style.cursor = feature ? 'pointer' : '';
    });
    _defineProperty(this, "_hoverAtPointer", () => {
      if (this._pointer && this._mapgl) {
        this.onMouseMove(_objectSpread(_objectSpread({}, this._pointer), {}, {
          lngLat: this._mapgl.unproject(this._pointer.point)
        }));
      }
    });
    // Remove rendered class if rendering is happening
    _defineProperty(this, "onRender", () => {
      this._removeClass(renderedClass);
      this._clearRenderTimeout();
    });
    // Add rendered class if map is idle
    _defineProperty(this, "onIdle", () => {
      if (this.getLayers().some(layer => layer._isLoading)) {
        return;
      }
      this._setRenderTimeout();
    });
    _defineProperty(this, "onMouseOut", evt => {
      const related = evt && evt.originalEvent && evt.originalEvent.relatedTarget;
      if (related && related.closest && OVERLAY_SELECTORS.some(sel => related.closest(sel))) {
        return;
      }
      this._pointer = null;
      this._endHover();
    });
    _defineProperty(this, "onError", evt => {
      // TODO: Use optional chaining when DHIS2 Maps 2.35 is not supported
      if (evt && evt.error && evt.error.message && console && console.error) {
        const {
          message
        } = evt.error;
        console.error(message === 'Failed to fetch' ? 'Failed to fetch map data, are you offline?' : message);
      }
    });
    const {
      locale,
      glyphs,
      scrollZoom
    } = options;
    (0, _rtlText.loadRTLTextPlugin)();
    const mapgl = new _maplibreGl.Map({
      container: el,
      style: (0, _style.mapStyle)({
        glyphs
      }),
      maxZoom: _layers.MAP_MAX_ZOOM,
      canvasContextAttributes: {
        preserveDrawingBuffer: true // TODO: required for map download, but reduced performance
      },
      attributionControl: false,
      locale: _controlsLocale.default,
      transformRequest: (0, _images.composeTransformRequest)(_images.transformRequest, (0, _glyphs.createFontTransformRequest)(glyphs)),
      scrollZoom
    });
    this._mapgl = mapgl;
    this._glyphs = glyphs;
    this._renderTimeout = null;
    this._mouseMoveEnabled = true;
    this._hoveredLayer = null;
    this._hoveredFeatureId = null;
    this._hoveredFeatureLayerId = null;
    this._hoverHighlightLayer = null;
    this._pointer = null;
    this._hoverWhenLayerAdded = false;

    // Translate strings
    if (locale) {
      Object.keys(mapgl._locale).forEach(id => {
        const str = mapgl._locale[id];
        if (locale[str]) {
          mapgl._locale[id] = locale[str];
        }
      });
    }
    mapgl.on('render', this.onRender);
    mapgl.on('idle', this.onIdle);
    mapgl.on('load', this.onLoad);
    mapgl.on('click', this.onClick);
    mapgl.on('contextmenu', this.onContextMenu);
    mapgl.on('mousemove', this.onMouseMove);
    mapgl.on('mouseout', this.onMouseOut);
    mapgl.on('error', this.onError);
    /* Data and dataloading events are an indication that
     * the map is not done yet */
    mapgl.on('data', this._clearRenderTimeout);
    mapgl.on('dataloading', this._clearRenderTimeout);
    this._layers = [];
    this._controls = {};
    this._interactiveLayerIds = null;
    if (options.attributionControl !== false) {
      this.addControl({
        type: 'attribution'
      });
    }
  }
  fitBounds(bounds, fitBoundsOptions) {
    if (bounds) {
      this._mapgl.fitBounds(bounds, fitBoundsOptions || {
        padding: 10,
        duration: 0
      });
    }
  }
  fitWorld() {
    this.fitBounds([[-180, -90], [180, 90]]);
  }
  setView(lnglat, zoom) {
    this._mapgl.setCenter(lnglat);
    this._mapgl.setZoom(zoom);
  }
  getContainer() {
    return this._mapgl.getContainer();
  }
  getMapGL() {
    return this._mapgl;
  }
  async addLayer(layer) {
    this._layers.push(layer);
    this._interactiveLayerIds = null;
    if (!layer.isOnMap()) {
      await layer.addTo(this);
      this.fire('layeradd', this._layers);

      // Layer is removed while being created
      if (!this.hasLayer(layer)) {
        await this.removeLayer(layer);
      }
    }
    this.orderOverlays();
    if (this._hoverWhenLayerAdded) {
      this._hoverWhenLayerAdded = false;
      this._mapgl.once('idle', this._hoverAtPointer);
    }
  }
  async removeLayer(layer) {
    this._layers = this._layers.filter(l => l !== layer);
    this._interactiveLayerIds = null;

    // A removed layer no longer hears mouseleave; the layer added next gets the hover
    if (this._hoveredLayer && layer.hasLayerId(this._hoveredFeatureLayerId)) {
      this._endHover();
      this._hoverWhenLayerAdded = true;
    }
    await layer.removeFrom(this);
    this.fire('layerremove', this._layers);
  }

  // Reorder overlays on the map
  orderOverlays() {
    const layers = this.getLayers();
    const beforeId = this.getBeforeLayerId();
    for (let i = _layers.OVERLAY_START_POSITION; i < layers.length; i++) {
      const layer = layers[i];
      if (layer.isOnMap()) {
        layer.move(beforeId);
      }
    }
    this.fire('layersort');
  }
  remove() {
    const mapgl = this._mapgl;
    mapgl.off('render', this.onRender);
    mapgl.off('idle', this.onIdle);
    mapgl.off('load', this.onLoad);
    mapgl.off('click', this.onClick);
    mapgl.off('contextmenu', this.onContextMenu);
    mapgl.off('mousemove', this.onMouseMove);
    mapgl.off('mouseout', this.onMouseOut);
    mapgl.off('error', this.onError);
    mapgl.off('data', this._clearRenderTimeout);
    mapgl.off('dataloading', this._clearRenderTimeout);
    mapgl.remove();
    this._mapgl = null;
  }
  hasLayer(layer) {
    return !!this._layers.find(l => l === layer);
  }
  addControl(config) {
    const {
      type
    } = config;
    if (_controlTypes.default[type]) {
      const control = new _controlTypes.default[type](config);
      if (control.addTo) {
        control.addTo(this);
      } else {
        this._mapgl.addControl(control);
      }
      this._controls[type] = control;
    }
  }
  removeControl(control) {
    this._mapgl.removeControl(control);
  }
  createLayer(config) {
    if (_layerTypes.default[config.type]) {
      return new _layerTypes.default[config.type](config);
    } else {
      console.log('Unknown layer type', config.type);
      return new _Layer.default();
    }
  }
  resize() {
    this._mapgl.resize();
  }

  // Synchronize this map with other maps with the same id
  sync(id) {
    _sync.default.add(id, this._mapgl);
  }

  // Remove synchronize of this map
  unsync(id) {
    _sync.default.remove(id, this._mapgl);
  }
  setMouseMoveEnabled(val) {
    this._mouseMoveEnabled = val;
  }
  _resolveHoverTarget(evt, feature) {
    const layer = this.getLayerFromId(feature.layer.id);
    if (!layer) {
      return null;
    }
    layer.onMouseMove(evt, feature);
    return typeof layer.getSubLayerFromId === 'function' && layer.getSubLayerFromId(feature.layer.id) || layer;
  }
  _hideLabelUnlessOverOverlay(evt) {
    const target = evt?.originalEvent?.target;
    const isOverOverlay = target?.closest && OVERLAY_SELECTORS.some(sel => target.closest(sel));
    if (!isOverOverlay) {
      this.hideLabel();
    }
  }
  _updateHoveredLayer(hoverTarget, feature) {
    const featureId = feature?.properties?.id ?? null;
    const nextHover = hoverTarget && featureId !== null ? hoverTarget : null;
    if (nextHover === this._hoveredLayer && featureId === this._hoveredFeatureId) {
      return;
    }
    if (this._hoveredLayer) {
      this._hoveredLayer.fire('mouseleave');
    }
    if (nextHover) {
      nextHover.fire('mouseenter', {
        feature
      });
    }
    this._hoveredLayer = nextHover;
    this._hoveredFeatureId = nextHover ? featureId : null;
    this._hoveredFeatureLayerId = nextHover ? feature.layer.id : null;
    this._updateHoverHighlight(nextHover, feature);
  }
  _endHover() {
    this.hideLabel();
    if (this._hoveredLayer) {
      this._hoveredLayer.fire('mouseleave');
      this._hoveredLayer = null;
      this._hoveredFeatureId = null;
      this._hoveredFeatureLayerId = null;
      this._updateHoverHighlight(null);
    }
  }
  // Highlights the hovered feature unless its layer handles mouseenter itself
  _updateHoverHighlight(hoverTarget, feature) {
    // The top-level layer, so a group highlights the id in all its sub-layers
    const hoveredLayer = hoverTarget && this.getLayerFromId(feature.layer.id);
    const layer = hoveredLayer && !hoveredLayer.handlesMouseEnter() ? hoveredLayer : null;
    if (this._hoverHighlightLayer && this._hoverHighlightLayer !== layer) {
      this._hoverHighlightLayer.highlight(null);
    }
    if (layer) {
      layer.highlight(feature.properties.id);
    }
    this._hoverHighlightLayer = layer;
  }
  // Set hover state for features
  setHoverState(features) {
    // Only set hover state when features are changed
    if ((0, _core.getFeaturesString)(features) !== (0, _core.getFeaturesString)(this._hoverFeatures)) {
      if (this._hoverFeatures) {
        // Clear state for existing hover features
        this._hoverFeatures.forEach(feature => this.setFeatureState(feature, {
          hover: false
        }));
        this._hoverFeatures = null;
      }
      if (Array.isArray(features)) {
        this._hoverFeatures = features;
        features.forEach(feature => this.setFeatureState(feature, {
          hover: true
        }));
      }
    }
  }

  // Helper function to set feature state for source
  setFeatureState(feature = {}, state = {}) {
    const mapgl = this.getMapGL();
    const {
      source
    } = feature;
    if (source && mapgl.getSource(source)) {
      mapgl.setFeatureState(feature, state);
    }
  }
  // Returns the map zoom level
  getZoom() {
    return this.getMapGL().getZoom();
  }
  invalidateInteractiveLayerIds() {
    this._interactiveLayerIds = null;
  }
  getEventFeature(evt) {
    if (!this._interactiveLayerIds) {
      this._interactiveLayerIds = this.getLayers().filter(l => l.isInteractive()).flatMap(l => l.getInteractiveIds());
    }
    return this._interactiveLayerIds.length ? this._mapgl.queryRenderedFeatures(evt.point, {
      layers: this._interactiveLayerIds
    })[0] : undefined;
  }
  getLayerFromId(id) {
    return this._layers.find(layer => layer.hasLayerId(id));
  }
  getLayerAtIndex(index) {
    return this._layers[index];
  }
  getLayers() {
    this._layers.sort((a, b) => a.getIndex() - b.getIndex());
    return this._layers;
  }

  // Returns combined bounds for all vector layers
  getLayersBounds() {
    return (0, _geometry.getBoundsFromLayers)(this.getLayers());
  }

  // Returns the dom element of the control
  getControlContainer(type) {
    const control = this._controls[type];
    if (control) {
      return control._controlContainer || control._container;
    }
    return document.createElement('div'); // TODO: silent failure — should return null and let caller handle missing control
  }

  // Set before layer id for vector style basemap for labels on top
  setBeforeLayerId(beforeId) {
    this._beforeId = beforeId;
  }

  // Returns before layer id if exists among layers
  getBeforeLayerId() {
    return this._beforeId && this.styleIsLoaded() && this.getMapGL().getLayer(this._beforeId) ? this._beforeId : undefined;
  }
  styleIsLoaded() {
    return !this._styleIsLoading;
  }
  openPopup(content, lnglat, onClose) {
    if (!this._popup) {
      this._popup = new _Popup.default();
    }

    // Remove previous attached onClose event before setting new content
    this._popup.clear();
    this._popup.setLngLat(lnglat).setDOMContent(content).addTo(this);

    // (Re)set onClose event
    this._popup.onClose(onClose);
  }
  closePopup() {
    if (this._popup) {
      this._popup.remove();
    }
  }
  showLabel(content, lnglat, {
    isHTML = false
  } = {}) {
    if (!this._label) {
      this._label = new _Label.default();
    }
    const label = isHTML ? this._label.setHTML(content) : this._label.setText(content);
    label.setLngLat(lnglat);
    if (!this._label.isOpen()) {
      this._label.addTo(this._mapgl);
    }
  }
  hideLabel() {
    if (this._label) {
      this._label.remove();
    }
  }
  toggleScrollZoom(isEnabled) {
    this.getMapGL().scrollZoom[isEnabled ? 'enable' : 'disable']();
  }

  // Added to allow dashboards to be scrolled on touch devices
  // Map can be panned with two fingers instead of one
  toggleMultiTouch(isEnabled) {
    const mapgl = this.getMapGL();
    if (!this._multiTouch) {
      this._multiTouch = new _MultiTouch.default();
    }
    const hasControl = mapgl.hasControl(this._multiTouch);
    if (isEnabled && !hasControl) {
      mapgl.addControl(this._multiTouch);
    } else if (!isEnabled && hasControl) {
      mapgl.removeControl(this._multiTouch);
    }
  }

  // Only called within the API
  _updateAttributions() {
    if (this._controls.attribution) {
      this._controls.attribution._updateAttributions();
    }
  }
  _createClickEvent(evt) {
    const {
      lngLat
    } = evt;
    const type = 'click';
    const coordinates = [lngLat.lng, lngLat.lat];
    const {
      x,
      y
    } = this.getMapGL().project(lngLat);
    const position = [x, y];
    const feature = this.getEventFeature(evt);
    // Lets consumers distinguish a plain click from a ctrl/cmd-click.
    const {
      ctrlKey = false,
      metaKey = false
    } = evt.originalEvent || {};
    return {
      type,
      coordinates,
      position,
      feature,
      ctrlKey,
      metaKey
    };
  }
  _setRenderTimeout() {
    // Ensure pending timeout is cleared before setting a new one
    this._clearRenderTimeout();
    // Make sure the map stay rendered for at least 500ms
    this._renderTimeout = setTimeout(() => {
      this._addClass(renderedClass);
      this._renderTimeout = null;
    }, RENDER_TIMEOUT_DURATION);
  }
  _clearRenderTimeout() {
    if (this._renderTimeout) {
      clearTimeout(this._renderTimeout);
      this._renderTimeout = null;
    }
  }

  // Add class to map container
  _addClass(className) {
    if (this._mapgl) {
      const {
        classList
      } = this._mapgl._container;
      if (!classList.contains(className)) {
        classList.add(className);
      }
    }
  }

  // Remove class from map container
  _removeClass(className) {
    if (this._mapgl) {
      const {
        classList
      } = this._mapgl._container;
      if (classList.contains(className)) {
        classList.remove(className);
      }
    }
  }
}
exports.MapGL = MapGL;
var _default = exports.default = MapGL;