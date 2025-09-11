import { ClusterMonitor } from '../src/monitoring/ClusterMonitor';
import { SpotOceanClient, OceanCluster } from '../src/client/SpotOceanClient';
import * as winston from 'winston';

jest.mock('../src/client/SpotOceanClient');

describe('ClusterMonitor', () => {
  let clusterMonitor: ClusterMonitor;
  let mockClient: jest.Mocked<SpotOceanClient>;
  let mockLogger: winston.Logger;

  const mockCluster: OceanCluster = {
    id: 'o-12345',
    name: 'test-cluster',
    controllerClusterId: 'k8s-123',
    region: 'us-east-1',
    createdAt: '2023-01-01',
    updatedAt: '2023-01-01',
    capacity: {
      minimum: 1,
      maximum: 20,
      target: 10,
    },
    strategy: {
      spotPercentage: 80,
    },
  };

  beforeEach(() => {
    mockClient = {
      getOceanCluster: jest.fn(),
      getOceanClusters: jest.fn(),
    } as any;

    mockLogger = winston.createLogger({
      level: 'silent',
      transports: [],
    });

    clusterMonitor = new ClusterMonitor(mockClient, mockLogger);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('collectClusterMetrics', () => {
    it('should collect metrics for a cluster', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      const metrics = await clusterMonitor.collectClusterMetrics('o-12345');

      expect(mockClient.getOceanCluster).toHaveBeenCalledWith('o-12345');
      expect(metrics).toBeDefined();
      expect(metrics.clusterId).toBe('o-12345');
      expect(metrics.nodeCount).toBeGreaterThanOrEqual(0);
      expect(metrics.cpuUtilization).toBeGreaterThanOrEqual(0);
      expect(metrics.memoryUtilization).toBeGreaterThanOrEqual(0);
      expect(metrics.storageUtilization).toBeGreaterThanOrEqual(0);
    });

    it('should handle cluster not found', async () => {
      mockClient.getOceanCluster.mockResolvedValue(null);

      await expect(
        clusterMonitor.collectClusterMetrics('non-existent')
      ).rejects.toThrow('Cluster non-existent not found');
    });

    it('should include performance history when available', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      const metrics = await clusterMonitor.collectClusterMetrics('o-12345');

      expect(metrics.performanceHistory).toBeDefined();
      expect(Array.isArray(metrics.performanceHistory)).toBe(true);
    });
  });

  describe('getClusterHealth', () => {
    it('should calculate cluster health score', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      const health = await clusterMonitor.getClusterHealth('o-12345');

      expect(health).toBeDefined();
      expect(health.clusterId).toBe('o-12345');
      expect(health.overallHealth).toMatch(/^(excellent|good|warning|critical)$/);
      expect(health.healthScore).toBeGreaterThanOrEqual(0);
      expect(health.healthScore).toBeLessThanOrEqual(10);
      expect(health.performanceScore).toBeGreaterThanOrEqual(0);
      expect(health.reliabilityScore).toBeGreaterThanOrEqual(0);
      expect(health.costEfficiency).toBeGreaterThanOrEqual(0);
    });

    it('should return critical health for very low scores', async () => {
      // Mock a cluster with concerning metrics
      const unhealthyCluster = {
        ...mockCluster,
        capacity: {
          minimum: 1,
          maximum: 20,
          target: 19, // Near maximum, indicating strain
        },
      };
      mockClient.getOceanCluster.mockResolvedValue(unhealthyCluster);

      const health = await clusterMonitor.getClusterHealth('o-12345');

      expect(health.overallHealth).toBe('critical');
      expect(health.healthScore).toBeLessThan(5);
    });

    it('should include cost efficiency metrics', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      const health = await clusterMonitor.getClusterHealth('o-12345');

      expect(health.costEfficiency).toBeGreaterThan(0);
      expect(health.estimatedMonthlyCost).toBeGreaterThan(0);
    });
  });

  describe('generateRecommendations', () => {
    it('should generate optimization recommendations', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      const recommendations = await clusterMonitor.generateRecommendations('o-12345');

      expect(Array.isArray(recommendations)).toBe(true);
      recommendations.forEach(rec => {
        expect(rec.id).toBeDefined();
        expect(rec.clusterId).toBe('o-12345');
        expect(rec.title).toBeDefined();
        expect(rec.description).toBeDefined();
        expect(['capacity', 'spot-percentage', 'instance-types', 'cost']).toContain(rec.category);
        expect(['high', 'medium', 'low']).toContain(rec.priority);
        expect(['pending', 'approved', 'rejected', 'applied']).toContain(rec.status);
        expect(rec.estimatedMonthlySavings).toBeGreaterThanOrEqual(0);
        expect(['low', 'medium', 'high']).toContain(rec.impact);
        expect(Array.isArray(rec.changes)).toBe(true);
      });
    });

    it('should generate capacity recommendations for over-utilized clusters', async () => {
      // Mock a cluster running near capacity
      const overUtilizedCluster = {
        ...mockCluster,
        capacity: {
          minimum: 1,
          maximum: 20,
          target: 18,
        },
      };
      mockClient.getOceanCluster.mockResolvedValue(overUtilizedCluster);

      const recommendations = await clusterMonitor.generateRecommendations('o-12345');

      const capacityRec = recommendations.find(r => r.category === 'capacity');
      expect(capacityRec).toBeDefined();
      expect(capacityRec!.priority).toBe('high');
      expect(capacityRec!.changes.length).toBeGreaterThan(0);
    });

    it('should generate spot percentage recommendations for low spot usage', async () => {
      // Mock a cluster with low spot percentage
      const lowSpotCluster = {
        ...mockCluster,
        strategy: {
          spotPercentage: 30, // Low spot usage
        },
      };
      mockClient.getOceanCluster.mockResolvedValue(lowSpotCluster);

      const recommendations = await clusterMonitor.generateRecommendations('o-12345');

      const spotRec = recommendations.find(r => r.category === 'spot-percentage');
      expect(spotRec).toBeDefined();
      expect(spotRec!.estimatedMonthlySavings).toBeGreaterThan(0);
    });

    it('should not generate recommendations for well-optimized clusters', async () => {
      // Mock a well-optimized cluster
      const optimizedCluster = {
        ...mockCluster,
        capacity: {
          minimum: 1,
          maximum: 20,
          target: 5, // Conservative target
        },
        strategy: {
          spotPercentage: 90, // High spot usage
        },
      };
      mockClient.getOceanCluster.mockResolvedValue(optimizedCluster);

      const recommendations = await clusterMonitor.generateRecommendations('o-12345');

      // Should have fewer or no recommendations
      expect(recommendations.length).toBeLessThanOrEqual(2);
    });
  });

  describe('getHeadroomMetrics', () => {
    it('should calculate headroom metrics', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      const headroom = await clusterMonitor.getHeadroomMetrics('o-12345');

      expect(headroom).toBeDefined();
      expect(headroom.clusterId).toBe('o-12345');
      expect(headroom.availableCpuCores).toBeGreaterThanOrEqual(0);
      expect(headroom.availableMemoryGb).toBeGreaterThanOrEqual(0);
      expect(headroom.cpuHeadroomPercent).toBeGreaterThanOrEqual(0);
      expect(headroom.memoryHeadroomPercent).toBeGreaterThanOrEqual(0);
      expect(headroom.recommendedBufferPercent).toBeGreaterThanOrEqual(0);
    });

    it('should include workload distribution', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      const headroom = await clusterMonitor.getHeadroomMetrics('o-12345');

      expect(headroom.workloadDistribution).toBeDefined();
      expect(Array.isArray(headroom.workloadDistribution)).toBe(true);

      if (headroom.workloadDistribution.length > 0) {
        headroom.workloadDistribution.forEach(workload => {
          expect(workload.workloadType).toBeDefined();
          expect(workload.percentage).toBeGreaterThanOrEqual(0);
          expect(workload.percentage).toBeLessThanOrEqual(1);
          expect(workload.cpuCores).toBeGreaterThanOrEqual(0);
          expect(workload.memoryGb).toBeGreaterThanOrEqual(0);
        });
      }
    });

    it('should include capacity predictions when available', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      const headroom = await clusterMonitor.getHeadroomMetrics('o-12345');

      if (headroom.predictions) {
        expect(Array.isArray(headroom.predictions)).toBe(true);
        headroom.predictions.forEach(prediction => {
          expect(prediction.timestamp).toBeDefined();
          expect(prediction.predictedCpuUtilization).toBeGreaterThanOrEqual(0);
          expect(prediction.predictedMemoryUtilization).toBeGreaterThanOrEqual(0);
        });
      }
    });

    it('should provide headroom recommendations', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      const headroom = await clusterMonitor.getHeadroomMetrics('o-12345');

      if (headroom.recommendations) {
        expect(Array.isArray(headroom.recommendations)).toBe(true);
        headroom.recommendations.forEach(rec => {
          expect(rec.title).toBeDefined();
          expect(rec.description).toBeDefined();
          expect(['low', 'medium', 'high']).toContain(rec.impact);
        });
      }
    });
  });

  describe('error handling', () => {
    it('should handle API errors gracefully', async () => {
      mockClient.getOceanCluster.mockRejectedValue(new Error('API Error'));

      await expect(
        clusterMonitor.collectClusterMetrics('o-12345')
      ).rejects.toThrow('API Error');
    });

    it('should log errors appropriately', async () => {
      const logSpy = jest.spyOn(mockLogger, 'error');
      mockClient.getOceanCluster.mockRejectedValue(new Error('API Error'));

      try {
        await clusterMonitor.collectClusterMetrics('o-12345');
      } catch (error) {
        // Expected to throw
      }

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to collect metrics'),
        expect.objectContaining({
          clusterId: 'o-12345',
        })
      );
    });
  });

  describe('caching', () => {
    it('should cache metrics for performance', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);

      // First call
      await clusterMonitor.collectClusterMetrics('o-12345');
      // Second call should use cache
      await clusterMonitor.collectClusterMetrics('o-12345');

      // Should only call the API once due to caching
      expect(mockClient.getOceanCluster).toHaveBeenCalledTimes(1);
    });
  });
});