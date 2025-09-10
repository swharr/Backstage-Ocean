import { SpotOceanClient } from '../src/client/SpotOceanClient';
import axios from 'axios';
import * as winston from 'winston';

jest.mock('axios');

describe('SpotOceanClient', () => {
  let client: SpotOceanClient;
  let mockAxiosInstance: jest.Mocked<any>;
  let logger: winston.Logger;

  beforeEach(() => {
    mockAxiosInstance = {
      get: jest.fn(),
      post: jest.fn(),
      put: jest.fn(),
      delete: jest.fn(),
    };

    (axios.create as jest.Mock).mockReturnValue(mockAxiosInstance);

    logger = winston.createLogger({
      silent: true,
    });

    client = new SpotOceanClient(
      {
        baseUrl: 'https://api.spotinst.io',
        accountId: 'test-account',
        token: 'test-token',
      },
      logger,
    );
  });

  describe('getOceanClusters', () => {
    it('should fetch ocean clusters successfully', async () => {
      const mockClusters = [
        {
          id: 'o-12345',
          name: 'test-cluster',
          controllerClusterId: 'k8s-cluster-1',
          region: 'us-west-2',
          createdAt: '2024-01-01T00:00:00Z',
          updatedAt: '2024-01-01T00:00:00Z',
        },
      ];

      mockAxiosInstance.get.mockResolvedValue({
        data: {
          response: {
            items: mockClusters,
          },
        },
      });

      const clusters = await client.getOceanClusters();
      expect(clusters).toEqual(mockClusters);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/ocean/aws/k8s/cluster');
    });

    it('should handle empty response', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: {
          response: {},
        },
      });

      const clusters = await client.getOceanClusters();
      expect(clusters).toEqual([]);
    });

    it('should throw error on failure', async () => {
      const error = new Error('Network error');
      mockAxiosInstance.get.mockRejectedValue(error);

      await expect(client.getOceanClusters()).rejects.toThrow('Network error');
    });
  });

  describe('getLaunchSpecs', () => {
    it('should fetch launch specs for a given ocean ID', async () => {
      const mockLaunchSpecs = [
        {
          id: 'ols-12345',
          name: 'test-launch-spec',
          oceanId: 'o-12345',
          imageId: 'ami-12345',
        },
      ];

      mockAxiosInstance.get.mockResolvedValue({
        data: {
          response: {
            items: mockLaunchSpecs,
          },
        },
      });

      const specs = await client.getLaunchSpecs('o-12345');
      expect(specs).toEqual(mockLaunchSpecs);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith(
        '/ocean/aws/k8s/launchSpec',
        {
          params: {
            oceanId: 'o-12345',
          },
        },
      );
    });
  });

  describe('getElastigroups', () => {
    it('should fetch elastigroups successfully', async () => {
      const mockElastigroups = [
        {
          id: 'sig-12345',
          name: 'test-elastigroup',
          region: 'us-west-2',
          capacity: {
            target: 2,
            minimum: 1,
            maximum: 5,
          },
          strategy: {
            risk: 100,
          },
          compute: {
            instanceTypes: {
              ondemand: 't3.medium',
              spot: ['t3.medium', 't3.large'],
            },
            availabilityZones: [
              {
                name: 'us-west-2a',
              },
            ],
          },
        },
      ];

      mockAxiosInstance.get.mockResolvedValue({
        data: {
          response: {
            items: mockElastigroups,
          },
        },
      });

      const groups = await client.getElastigroups();
      expect(groups).toEqual(mockElastigroups);
      expect(mockAxiosInstance.get).toHaveBeenCalledWith('/aws/ec2/group');
    });
  });

  describe('testConnection', () => {
    it('should return true when connection is successful', async () => {
      mockAxiosInstance.get.mockResolvedValue({
        data: {
          response: {
            items: [],
          },
        },
      });

      const result = await client.testConnection();
      expect(result).toBe(true);
    });

    it('should return false when connection fails', async () => {
      mockAxiosInstance.get.mockRejectedValue(new Error('Connection failed'));

      const result = await client.testConnection();
      expect(result).toBe(false);
    });
  });
});