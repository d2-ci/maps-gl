"use strict";

var _filters = require("../../utils/filters.js");
var _highlightOverlay = require("../../utils/highlightOverlay.js");
var _Cluster = _interopRequireDefault(require("../Cluster.js"));
function _interopRequireDefault(e) { return e && e.__esModule ? e : { default: e }; }
/* global mockMap, mockMapGL */

jest.mock('../../utils/highlightOverlay.js');
const findLabelLayer = cluster => cluster.getLayers().find(layer => layer.id === `${cluster.getId()}-label`);
const data = [{
  type: 'Feature',
  properties: {
    id: 'a'
  },
  geometry: {
    type: 'Point',
    coordinates: [0, 0]
  }
}, {
  type: 'Feature',
  properties: {
    id: 'b'
  },
  geometry: {
    type: 'Point',
    coordinates: [1, 1]
  }
}];
describe('Cluster', () => {
  it('Should not add a label layer when label is not set', () => {
    const cluster = new _Cluster.default({});
    expect(findLabelLayer(cluster)).toBeUndefined();
  });
  it('Should add a label layer reading from the point source', () => {
    const cluster = new _Cluster.default({
      label: '{name}'
    });
    const layer = findLabelLayer(cluster);
    expect(layer).toBeDefined();
    expect(layer.source).toBe(cluster.getId());
    expect(layer.filter).toEqual(_filters.isClusterPoint);
  });
  it('Should apply labelStyle to the label layer', () => {
    const cluster = new _Cluster.default({
      label: '{name}',
      labelStyle: {
        fontSize: 14,
        color: '#fff'
      }
    });
    const layer = findLabelLayer(cluster);
    expect(layer.layout['text-size']).toBe(14);
    expect(layer.paint['text-color']).toBe('#fff');
  });
  it('Should not let labelStyle override id, label or radius', () => {
    const cluster = new _Cluster.default({
      label: '{name}',
      radius: 5,
      labelStyle: {
        radius: 999,
        label: 'nope'
      }
    });
    const layer = findLabelLayer(cluster);
    expect(layer.layout['text-field']).toEqual(['case', ['has', 'name'], ['get', 'name'], '']);
    // offset = radius / fontSize + 0.4, using the explicit radius (5),
    // not the one smuggled in via labelStyle (999)
    expect(layer.layout['text-offset'][1]).toBeCloseTo(5 / 12 + 0.4);
  });
  describe('setVisibleIds', () => {
    beforeEach(() => {
      jest.resetAllMocks();
      // addTo() sets the opacity, which reads the map style
      mockMapGL.getStyle.mockReturnValue({
        layers: []
      });
    });
    it('Should re-send only the matching features as the source data, so clustering recomputes from just the visible subset', () => {
      const cluster = new _Cluster.default({
        data
      });
      const source = {
        setData: jest.fn()
      };
      mockMapGL.getSource.mockReturnValue(source);
      cluster.addTo(mockMap);
      cluster.setVisibleIds(['b']);
      expect(source.setData).toHaveBeenCalledWith({
        type: 'FeatureCollection',
        features: [expect.objectContaining({
          properties: {
            id: 'b'
          }
        })]
      });
    });
    it('Should re-send only the visible features once added again, e.g. after a basemap switch', () => {
      const cluster = new _Cluster.default({
        data
      });
      const source = {
        setData: jest.fn()
      };
      mockMapGL.getSource.mockReturnValue(source);
      cluster.setVisibleIds(['b']);
      expect(source.setData).not.toHaveBeenCalled();
      mockMap.styleIsLoaded.mockReturnValue(true);
      cluster.addTo(mockMap);
      expect(source.setData).toHaveBeenCalledWith({
        type: 'FeatureCollection',
        features: [expect.objectContaining({
          properties: {
            id: 'b'
          }
        })]
      });
    });
    it('Should not re-send and re-cluster every feature for unchanged ids, e.g. null right after the layer is created', () => {
      const cluster = new _Cluster.default({
        data
      });
      const source = {
        setData: jest.fn()
      };
      mockMapGL.getSource.mockReturnValue(source);
      cluster.addTo(mockMap);
      cluster.setVisibleIds(null);
      expect(source.setData).not.toHaveBeenCalled();
    });
    it('Should restore the full feature set when ids is cleared', () => {
      const cluster = new _Cluster.default({
        data
      });
      const source = {
        setData: jest.fn()
      };
      mockMapGL.getSource.mockReturnValue(source);
      cluster.addTo(mockMap);
      cluster.setVisibleIds(['b']);
      cluster.setVisibleIds(null);
      expect(source.setData).toHaveBeenLastCalledWith({
        type: 'FeatureCollection',
        features: cluster.getFeatures()
      });
    });
    it('Should no-op when the source is not available', () => {
      const cluster = new _Cluster.default({
        data
      });
      mockMapGL.getSource.mockReturnValue(undefined);
      cluster.addTo(mockMap);
      expect(() => cluster.setVisibleIds(['b'])).not.toThrow();
    });
    it('Should refresh the separate polygon source once the map settles, when the cluster has polygon features', () => {
      const polygonData = [{
        type: 'Feature',
        properties: {
          id: 'p'
        },
        geometry: {
          type: 'Polygon',
          coordinates: [[[0, 0], [0, 1], [1, 1], [0, 0]]]
        }
      }];
      const cluster = new _Cluster.default({
        data: polygonData
      });
      const source = {
        setData: jest.fn()
      };
      mockMapGL.getSource.mockReturnValue(source);
      cluster.updatePolygons = jest.fn();
      cluster.addTo(mockMap);
      cluster.setVisibleIds(['p']);
      expect(mockMapGL.once).toHaveBeenCalledWith('idle', cluster.updatePolygons);
    });
    it('Should not register an idle listener when the cluster has no polygon features', () => {
      const cluster = new _Cluster.default({
        data
      });
      const source = {
        setData: jest.fn()
      };
      mockMapGL.getSource.mockReturnValue(source);
      cluster.addTo(mockMap);
      cluster.setVisibleIds(['b']);
      expect(mockMapGL.once).not.toHaveBeenCalled();
    });
    it('Should replace, not stack, the pending idle listener on repeated calls', () => {
      const polygonData = [{
        type: 'Feature',
        properties: {
          id: 'p'
        },
        geometry: {
          type: 'Polygon',
          coordinates: [[[0, 0], [0, 1], [1, 1], [0, 0]]]
        }
      }];
      const cluster = new _Cluster.default({
        data: polygonData
      });
      mockMapGL.getSource.mockReturnValue({
        setData: jest.fn()
      });
      cluster.addTo(mockMap);
      cluster.setVisibleIds(['p']);
      cluster.setVisibleIds(null);
      expect(mockMapGL.off).toHaveBeenCalledWith('idle', cluster.updatePolygons);
      expect(mockMapGL.once).toHaveBeenCalledTimes(2);
    });
    it('Should drop a hovered/selected id from the overlay once setVisibleIds() filters it out', () => {
      const cluster = new _Cluster.default({
        data
      });
      mockMapGL.getSource.mockReturnValue({
        setData: jest.fn()
      });
      cluster.addTo(mockMap);
      cluster.highlight(['a', 'b']);
      _highlightOverlay.updateHighlightOverlay.mockClear();
      cluster.setVisibleIds(['b']);
      expect(_highlightOverlay.updateHighlightOverlay).toHaveBeenCalledTimes(1);
      expect(_highlightOverlay.updateHighlightOverlay.mock.lastCall[1].features).toMatchObject([{
        properties: {
          id: 'b'
        }
      }]);
    });
    it('Should restore a hovered/selected id to the overlay once setVisibleIds() clears the restriction that had hidden it', () => {
      const cluster = new _Cluster.default({
        data
      });
      mockMapGL.getSource.mockReturnValue({
        setData: jest.fn()
      });
      cluster.addTo(mockMap);
      cluster.highlight(['a', 'b']);
      cluster.setVisibleIds(['b']);
      _highlightOverlay.updateHighlightOverlay.mockClear();
      cluster.setVisibleIds(null);
      expect(_highlightOverlay.updateHighlightOverlay).toHaveBeenCalledTimes(1);
      expect(_highlightOverlay.updateHighlightOverlay.mock.lastCall[1].features).toMatchObject([{
        properties: {
          id: 'a'
        }
      }, {
        properties: {
          id: 'b'
        }
      }]);
    });
    it('Should close an open spider, since its legs and cluster id belong to the old data', () => {
      const cluster = new _Cluster.default({
        data
      });
      mockMapGL.getSource.mockReturnValue({
        setData: jest.fn()
      });
      cluster.addTo(mockMap);
      const unspiderfy = jest.spyOn(cluster.spider, 'unspiderfy');
      cluster.setVisibleIds(['b']);
      expect(unspiderfy).toHaveBeenCalledTimes(1);
    });
  });
  describe('onRemove', () => {
    it('Should drop the pending idle listener, so it cannot fire after removal', () => {
      const cluster = new _Cluster.default({
        data: [{
          type: 'Feature',
          properties: {
            id: 'p'
          },
          geometry: {
            type: 'Polygon',
            coordinates: [[[0, 0], [0, 1], [1, 1], [0, 0]]]
          }
        }]
      });
      mockMapGL.getStyle.mockReturnValue({
        layers: []
      });
      mockMapGL.getSource.mockReturnValue({
        setData: jest.fn()
      });
      cluster.addTo(mockMap);
      cluster.setVisibleIds(['p']);
      mockMapGL.off.mockClear();
      cluster.removeFrom(mockMap);
      expect(mockMapGL.off).toHaveBeenCalledWith('idle', cluster.updatePolygons);
    });
  });
  describe('getFeaturesById', () => {
    it('Should resolve against the post-polygon-to-point-conversion features, not a stale reference', () => {
      const polygonData = [{
        type: 'Feature',
        properties: {
          id: 'p'
        },
        geometry: {
          type: 'Polygon',
          coordinates: [[[0, 0], [0, 1], [1, 1], [0, 0]]]
        }
      }];
      const cluster = new _Cluster.default({
        data: polygonData
      });
      const [feature] = cluster.getFeaturesById('p');
      expect(feature.geometry.type).toBe('Point');
      expect(feature.properties.isPolygon).toBe(true);
    });
  });
});