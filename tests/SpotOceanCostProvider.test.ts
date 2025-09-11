import { SpotOceanCostProvider } from '../src/providers/SpotOceanCostProvider';
import { SpotOceanClient } from '../src/client/SpotOceanClient';
import { EntityProviderConnection } from '@backstage/plugin-catalog-node';
import { LoggerService } from '@backstage/backend-plugin-api';
import { Config } from '@backstage/config';

jest.mock('../src/client/SpotOceanClient');

describe('SpotOceanCostProvider', () => {
  let provider: SpotOceanCostProvider;
  let mockClient: jest.Mocked<SpotOceanClient>;
  let mockConnection: jest.Mocked<EntityProviderConnection>;
  let mockLogger: jest.Mocked<LoggerService>;
  let mockConfig: jest.Mocked<Config>;

  beforeEach(() => {
    mockClient = {
      getCostAttribution: jest.fn(),
      getTeamCostSummary: jest.fn(),
      getServiceCostSummary: jest.fn(),
    } as any;

    mockConnection = {
      applyMutation: jest.fn(),
    } as any;

    mockLogger = {
      info: jest.fn(),
      error: jest.fn(),
      warn: jest.fn(),
      debug: jest.fn(),
    } as any;

    mockConfig = {
      getString: jest.fn(),
      getOptionalNumber: jest.fn(),
    } as any;

    // Setup config mocks
    mockConfig.getString.mockImplementation((key: string) => {
      const values: Record<string, string> = {
        id: 'test-provider',
        baseUrl: 'https://api.spotinst.io',
        accountId: 'test-account',
        token: 'test-token',
      };
      return values[key];
    });

    mockConfig.getOptionalNumber.mockReturnValue(30); // costPeriodDays

    (SpotOceanClient as jest.MockedClass<typeof SpotOceanClient>).mockImplementation(
      () => mockClient
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('fromConfig', () => {
    it('should create provider from config', () => {
      const provider = SpotOceanCostProvider.fromConfig(mockConfig, {
        discovery: {} as any,
        logger: mockLogger,
      });

      expect(provider).toBeInstanceOf(SpotOceanCostProvider);
      expect(provider.getProviderName()).toBe('spot-ocean-cost-provider:test-provider');
    });

    it('should use custom cost period days from config', () => {
      mockConfig.getOptionalNumber.mockReturnValue(14);

      SpotOceanCostProvider.fromConfig(mockConfig, {
        discovery: {} as any,
        logger: mockLogger,
      });

      expect(mockConfig.getOptionalNumber).toHaveBeenCalledWith('costPeriodDays');
    });
  });

  describe('refresh', () => {
    beforeEach(() => {
      provider = SpotOceanCostProvider.fromConfig(mockConfig, {
        discovery: {} as any,
        logger: mockLogger,
      });
    });

    it('should refresh cost entities successfully', async () => {
      const mockCostData = [
        {
          resourceId: 'o-12345',
          resourceType: 'ocean-cluster' as const,
          resourceName: 'test-cluster',
          period: { start: '2023-01-01', end: '2023-01-31' },
          costs: { compute: 500, storage: 100, network: 50, total: 650 },
          currency: 'USD',
          usageMetrics: { spotSavings: 150 },
          tags: {},
          team: 'backend',
          service: 'api',
          environment: 'prod',
        },
      ];

      const mockTeamSummary = [
        {
          team: 'backend',
          period: { start: '2023-01-01', end: '2023-01-31' },
          totalCost: 650,
          currency: 'USD',
          resources: [
            {
              resourceId: 'o-12345',
              resourceName: 'test-cluster',
              resourceType: 'ocean-cluster',
              cost: 650,
              spotSavings: 150,
            },
          ],
          breakdown: { compute: 500, storage: 100, network: 50 },
        },
      ];

      const mockServiceSummary = [
        {
          service: 'api',
          period: { start: '2023-01-01', end: '2023-01-31' },
          totalCost: 650,
          currency: 'USD',
          resources: [
            {
              resourceId: 'o-12345',
              resourceName: 'test-cluster',
              resourceType: 'ocean-cluster',
              cost: 650,
              spotSavings: 150,
            },
          ],
          breakdown: { compute: 500, storage: 100, network: 50 },
          teams: ['backend'],
        },
      ];

      mockClient.getCostAttribution.mockResolvedValue(mockCostData);
      mockClient.getTeamCostSummary.mockResolvedValue(mockTeamSummary);
      mockClient.getServiceCostSummary.mockResolvedValue(mockServiceSummary);

      await provider.connect(mockConnection);
      await provider.refresh();

      expect(mockConnection.applyMutation).toHaveBeenCalledWith({
        type: 'full',
        entities: expect.arrayContaining([
          expect.objectContaining({
            entity: expect.objectContaining({
              kind: 'Resource',
              spec: expect.objectContaining({
                type: 'spot-cost-attribution',
              }),
            }),
            locationKey: 'spot-ocean-cost-provider:test-provider',
          }),
          expect.objectContaining({
            entity: expect.objectContaining({
              kind: 'Resource',
              spec: expect.objectContaining({
                type: 'spot-team-cost-summary',
              }),
            }),
            locationKey: 'spot-ocean-cost-provider:test-provider',
          }),
          expect.objectContaining({
            entity: expect.objectContaining({
              kind: 'Resource',
              spec: expect.objectContaining({
                type: 'spot-service-cost-summary',
              }),
            }),
            locationKey: 'spot-ocean-cost-provider:test-provider',
          }),
        ]),
      });

      expect(mockLogger.info).toHaveBeenCalledWith('Refreshing Spot Ocean cost entities');
      expect(mockLogger.info).toHaveBeenCalledWith('Applied 3 cost entities from Spot Ocean');
    });

    it('should handle refresh errors', async () => {
      const error = new Error('API Error');
      mockClient.getCostAttribution.mockRejectedValue(error);

      await provider.connect(mockConnection);

      await expect(provider.refresh()).rejects.toThrow('API Error');
      expect(mockLogger.error).toHaveBeenCalledWith(
        'Failed to refresh Spot Ocean cost entities',
        error
      );
    });

    it('should throw error if not connected', async () => {
      await expect(provider.refresh()).rejects.toThrow('Not connected');
    });
  });

  describe('entity creation', () => {
    beforeEach(() => {
      provider = SpotOceanCostProvider.fromConfig(mockConfig, {
        discovery: {} as any,
        logger: mockLogger,
      });
    });

    it('should create cost attribution entity correctly', async () => {
      const mockCostData = [
        {
          resourceId: 'o-12345',
          resourceType: 'ocean-cluster' as const,
          resourceName: 'test-cluster',
          period: { start: '2023-01-01', end: '2023-01-31' },
          costs: { compute: 500, storage: 100, network: 50, total: 650 },
          currency: 'USD',
          usageMetrics: {
            spotSavings: 150,
            spotSavingsPercentage: 23.1,
            cpuHours: 100,
            memoryGbHours: 200,
            instanceHours: 50,
          },
          tags: { Team: 'backend', Service: 'api' },
          team: 'backend',
          service: 'api',
          environment: 'prod',
        },
      ];

      mockClient.getCostAttribution.mockResolvedValue(mockCostData);
      mockClient.getTeamCostSummary.mockResolvedValue([]);
      mockClient.getServiceCostSummary.mockResolvedValue([]);

      await provider.connect(mockConnection);
      await provider.refresh();

      const call = mockConnection.applyMutation.mock.calls[0][0];
      // For full mutation type, entities is the property name
      const costEntity = (call as any).entities[0].entity;

      expect(costEntity).toMatchObject({
        apiVersion: 'backstage.io/v1alpha1',
        kind: 'Resource',
        metadata: {
          name: 'ocean-cluster-o-12345-cost',
          title: 'Cost: test-cluster',
          annotations: {
            'spot.io/resource-id': 'o-12345',
            'spot.io/resource-type': 'ocean-cluster',
            'spot.io/total-cost': '650',
            'spot.io/currency': 'USD',
            'spot.io/spot-savings': '150',
            'spot.io/spot-savings-percentage': '23.1',
            'spot.io/team': 'backend',
            'spot.io/service': 'api',
            'spot.io/environment': 'prod',
          },
          labels: {
            'spot-cost-attribution': 'true',
            'resource-type': 'ocean-cluster',
            team: 'backend',
            service: 'api',
            environment: 'prod',
          },
          tags: [
            'spot-ocean',
            'cost',
            'ocean-cluster',
            'backend',
            'api',
            'prod',
          ],
        },
        spec: {
          type: 'spot-cost-attribution',
          owner: 'backend',
          system: 'spot-ocean',
          dependsOn: ['resource-default-ocean-cluster-o-12345'],
        },
      });
    });

    it('should create team cost summary entity correctly', async () => {
      const mockTeamSummary = [
        {
          team: 'backend',
          period: { start: '2023-01-01', end: '2023-01-31' },
          totalCost: 1250.75,
          currency: 'USD',
          resources: [
            {
              resourceId: 'o-12345',
              resourceName: 'cluster-1',
              resourceType: 'ocean-cluster',
              cost: 650,
              spotSavings: 150,
            },
            {
              resourceId: 'o-67890',
              resourceName: 'cluster-2',
              resourceType: 'ocean-cluster',
              cost: 600.75,
              spotSavings: 100,
            },
          ],
          breakdown: { compute: 1000, storage: 200, network: 50.75 },
        },
      ];

      mockClient.getCostAttribution.mockResolvedValue([]);
      mockClient.getTeamCostSummary.mockResolvedValue(mockTeamSummary);
      mockClient.getServiceCostSummary.mockResolvedValue([]);

      await provider.connect(mockConnection);
      await provider.refresh();

      const call = mockConnection.applyMutation.mock.calls[0][0];
      const teamEntity = (call as any).entities[0].entity;

      expect(teamEntity).toMatchObject({
        apiVersion: 'backstage.io/v1alpha1',
        kind: 'Resource',
        metadata: {
          name: 'team-backend-cost-summary',
          title: 'Team Cost: backend',
          annotations: {
            'spot.io/team': 'backend',
            'spot.io/total-cost': '1250.75',
            'spot.io/currency': 'USD',
            'spot.io/resource-count': '2',
          },
          labels: {
            'spot-team-cost-summary': 'true',
            team: 'backend',
          },
          tags: ['spot-ocean', 'cost-summary', 'team', 'backend'],
        },
        spec: {
          type: 'spot-team-cost-summary',
          owner: 'backend',
          system: 'spot-ocean',
          dependsOn: [
            'resource-default-ocean-cluster-o-12345-cost',
            'resource-default-ocean-cluster-o-67890-cost',
          ],
        },
      });
    });
  });
});