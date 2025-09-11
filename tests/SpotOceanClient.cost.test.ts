import { SpotOceanClient } from '../src/client/SpotOceanClient';
import axios from 'axios';
import * as winston from 'winston';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('SpotOceanClient - Cost Attribution', () => {
  let client: SpotOceanClient;
  let mockLogger: winston.Logger;
  let mockAxiosInstance: any;

  beforeEach(() => {
    mockAxiosInstance = {
      get: jest.fn(),
    };
    
    mockedAxios.create.mockReturnValue(mockAxiosInstance);
    
    mockLogger = winston.createLogger({
      level: 'silent',
      transports: [],
    });

    client = new SpotOceanClient(
      {
        baseUrl: 'https://api.spotinst.io',
        accountId: 'test-account',
        token: 'test-token',
      },
      mockLogger,
    );
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('getCostAttribution', () => {
    it('should fetch cost attribution data successfully', async () => {
      const mockResponse = {
        data: {
          response: {
            items: [
              {
                resourceId: 'o-12345',
                resourceType: 'ocean',
                resourceName: 'test-cluster',
                fromDate: '2023-01-01',
                toDate: '2023-01-31',
                totalCost: 1000,
                computeCost: 800,
                storageCost: 150,
                networkCost: 50,
                currency: 'USD',
                usage: {
                  cpuHours: 100,
                  memoryGbHours: 200,
                  instanceHours: 50,
                },
                savings: {
                  spotSavings: 300,
                  spotSavingsPercentage: 30,
                },
                tags: {
                  Team: 'backend',
                  Service: 'api',
                  Environment: 'production',
                },
              },
            ],
          },
        },
      };

      mockAxiosInstance.get.mockResolvedValue(mockResponse);

      const result = await client.getCostAttribution({
        startDate: '2023-01-01',
        endDate: '2023-01-31',
      });

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/costs/analysis', {
        params: {
          fromDate: '2023-01-01',
          toDate: '2023-01-31',
        },
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        resourceId: 'o-12345',
        resourceType: 'ocean-cluster',
        resourceName: 'test-cluster',
        period: {
          start: '2023-01-01',
          end: '2023-01-31',
        },
        costs: {
          compute: 800,
          storage: 150,
          network: 50,
          total: 1000,
        },
        currency: 'USD',
        usageMetrics: {
          cpuHours: 100,
          memoryGbHours: 200,
          instanceHours: 50,
          spotSavings: 300,
          spotSavingsPercentage: 30,
        },
        tags: {
          Team: 'backend',
          Service: 'api',
          Environment: 'production',
        },
        team: 'backend',
        service: 'api',
        environment: 'production',
      });
    });

    it('should handle cost attribution with filters', async () => {
      const mockResponse = {
        data: {
          response: {
            items: [],
          },
        },
      };

      mockAxiosInstance.get.mockResolvedValue(mockResponse);

      await client.getCostAttribution({
        startDate: '2023-01-01',
        endDate: '2023-01-31',
        resourceIds: ['o-12345', 'o-67890'],
        resourceTypes: ['ocean-cluster'],
        groupBy: 'team',
      });

      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/costs/analysis', {
        params: {
          fromDate: '2023-01-01',
          toDate: '2023-01-31',
          resourceIds: 'o-12345,o-67890',
          resourceTypes: 'ocean-cluster',
          groupBy: 'team',
        },
      });
    });

    it('should handle API errors gracefully', async () => {
      const error = new Error('API Error');
      mockAxiosInstance.get.mockRejectedValue(error);

      await expect(
        client.getCostAttribution({
          startDate: '2023-01-01',
          endDate: '2023-01-31',
        })
      ).rejects.toThrow('API Error');
    });
  });

  describe('getTeamCostSummary', () => {
    it('should fetch and aggregate team cost summary', async () => {
      const mockCostData = [
        {
          resourceId: 'o-12345',
          resourceType: 'ocean-cluster' as const,
          resourceName: 'cluster-1',
          period: { start: '2023-01-01', end: '2023-01-31' },
          costs: { compute: 500, storage: 100, network: 50, total: 650 },
          currency: 'USD',
          usageMetrics: { spotSavings: 150 },
          tags: {},
          team: 'backend',
          service: 'api',
          environment: 'prod',
        },
        {
          resourceId: 'o-67890',
          resourceType: 'ocean-cluster' as const,
          resourceName: 'cluster-2',
          period: { start: '2023-01-01', end: '2023-01-31' },
          costs: { compute: 300, storage: 50, network: 25, total: 375 },
          currency: 'USD',
          usageMetrics: { spotSavings: 100 },
          tags: {},
          team: 'backend',
          service: 'worker',
          environment: 'prod',
        },
      ];

      // Mock the getCostAttribution method
      jest.spyOn(client, 'getCostAttribution').mockResolvedValue(mockCostData);

      const result = await client.getTeamCostSummary({
        startDate: '2023-01-01',
        endDate: '2023-01-31',
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        team: 'backend',
        period: { start: '2023-01-01', end: '2023-01-31' },
        totalCost: 1025,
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
            cost: 375,
            spotSavings: 100,
          },
        ],
        breakdown: {
          compute: 800,
          storage: 150,
          network: 75,
        },
      });
    });
  });

  describe('getServiceCostSummary', () => {
    it('should fetch and aggregate service cost summary', async () => {
      const mockCostData = [
        {
          resourceId: 'o-12345',
          resourceType: 'ocean-cluster' as const,
          resourceName: 'cluster-1',
          period: { start: '2023-01-01', end: '2023-01-31' },
          costs: { compute: 500, storage: 100, network: 50, total: 650 },
          currency: 'USD',
          usageMetrics: { spotSavings: 150 },
          tags: {},
          team: 'backend',
          service: 'api',
          environment: 'prod',
        },
        {
          resourceId: 'o-67890',
          resourceType: 'ocean-cluster' as const,
          resourceName: 'cluster-2',
          period: { start: '2023-01-01', end: '2023-01-31' },
          costs: { compute: 300, storage: 50, network: 25, total: 375 },
          currency: 'USD',
          usageMetrics: { spotSavings: 100 },
          tags: {},
          team: 'frontend',
          service: 'api',
          environment: 'prod',
        },
      ];

      // Mock the getCostAttribution method
      jest.spyOn(client, 'getCostAttribution').mockResolvedValue(mockCostData);

      const result = await client.getServiceCostSummary({
        startDate: '2023-01-01',
        endDate: '2023-01-31',
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        service: 'api',
        period: { start: '2023-01-01', end: '2023-01-31' },
        totalCost: 1025,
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
            cost: 375,
            spotSavings: 100,
          },
        ],
        breakdown: {
          compute: 800,
          storage: 150,
          network: 75,
        },
        teams: ['backend', 'frontend'],
      });
    });
  });

  describe('tag extraction methods', () => {
    it('should extract team from various tag formats', () => {
      const testCases = [
        { tags: { Team: 'backend' }, expected: 'backend' },
        { tags: { team: 'frontend' }, expected: 'frontend' },
        { tags: { Owner: 'devops' }, expected: 'devops' },
        { tags: { owner: 'platform' }, expected: 'platform' },
        { tags: { 'cost-center': 'engineering' }, expected: 'engineering' },
        { tags: {}, expected: undefined },
      ];

      testCases.forEach(({ tags, expected }) => {
        // Access private method via bracket notation for testing
        const result = (client as any).extractTeamFromTags(tags);
        expect(result).toBe(expected);
      });
    });

    it('should extract service from various tag formats', () => {
      const testCases = [
        { tags: { Service: 'api' }, expected: 'api' },
        { tags: { service: 'worker' }, expected: 'worker' },
        { tags: { Application: 'web-app' }, expected: 'web-app' },
        { tags: { application: 'mobile' }, expected: 'mobile' },
        { tags: { Component: 'database' }, expected: 'database' },
        { tags: { component: 'cache' }, expected: 'cache' },
        { tags: {}, expected: undefined },
      ];

      testCases.forEach(({ tags, expected }) => {
        // Access private method via bracket notation for testing
        const result = (client as any).extractServiceFromTags(tags);
        expect(result).toBe(expected);
      });
    });

    it('should map resource types correctly', () => {
      const testCases = [
        { input: 'ocean', expected: 'ocean-cluster' },
        { input: 'ocean-cluster', expected: 'ocean-cluster' },
        { input: 'k8s-cluster', expected: 'ocean-cluster' },
        { input: 'elastigroup', expected: 'elastigroup' },
        { input: 'asg', expected: 'elastigroup' },
        { input: 'launch-spec', expected: 'launch-spec' },
        { input: 'launchspec', expected: 'launch-spec' },
        { input: 'unknown', expected: 'elastigroup' }, // default case
      ];

      testCases.forEach(({ input, expected }) => {
        // Access private method via bracket notation for testing
        const result = (client as any).mapResourceType(input);
        expect(result).toBe(expected);
      });
    });
  });
});