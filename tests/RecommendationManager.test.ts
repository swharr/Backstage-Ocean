import { RecommendationManager } from '../src/monitoring/RecommendationManager';
import { SpotOceanClient, OceanCluster } from '../src/client/SpotOceanClient';
import { ClusterRecommendation } from '../src/monitoring/ClusterMonitor';
import * as winston from 'winston';

jest.mock('../src/client/SpotOceanClient');

describe('RecommendationManager', () => {
  let recommendationManager: RecommendationManager;
  let mockClient: jest.Mocked<SpotOceanClient>;
  let mockLogger: winston.Logger;

  const mockRecommendation: ClusterRecommendation = {
    id: 'rec-12345',
    clusterId: 'o-12345',
    title: 'Increase Spot Percentage',
    description: 'Increase spot instances to reduce costs',
    category: 'spot-percentage',
    priority: 'medium',
    status: 'pending',
    estimatedMonthlySavings: 500,
    impact: 'medium',
    changes: [
      {
        field: 'strategy.spotPercentage',
        currentValue: '50',
        proposedValue: '80',
        reason: 'Increase cost savings',
      },
    ],
    createdAt: new Date(),
    validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
  };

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
      spotPercentage: 50,
    },
  };

  beforeEach(() => {
    mockClient = {
      getOceanCluster: jest.fn(),
      updateOceanCluster: jest.fn(),
    } as any;

    mockLogger = winston.createLogger({
      level: 'silent',
      transports: [],
    });

    recommendationManager = new RecommendationManager(mockClient, mockLogger);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('requestApproval', () => {
    it('should create an approval request', async () => {
      const approvalRequest = await recommendationManager.requestApproval(
        mockRecommendation,
        'test-user',
        'Testing approval workflow'
      );

      expect(approvalRequest).toBeDefined();
      expect(approvalRequest.id).toMatch(/^req-\d+/);
      expect(approvalRequest.recommendationId).toBe(mockRecommendation.id);
      expect(approvalRequest.requestedBy).toBe('test-user');
      expect(approvalRequest.reason).toBe('Testing approval workflow');
      expect(approvalRequest.status).toBe('pending');
      expect(approvalRequest.estimatedSavings).toBe(mockRecommendation.estimatedMonthlySavings);
    });

    it('should validate recommendation before creating approval request', async () => {
      const invalidRecommendation = {
        ...mockRecommendation,
        status: 'applied' as const,
      };

      await expect(
        recommendationManager.requestApproval(
          invalidRecommendation,
          'test-user',
          'Testing'
        )
      ).rejects.toThrow('Recommendation rec-12345 is not in pending status');
    });

    it('should check if approval is already pending', async () => {
      // Create first approval request
      await recommendationManager.requestApproval(
        mockRecommendation,
        'user1',
        'First request'
      );

      // Try to create second approval request
      await expect(
        recommendationManager.requestApproval(
          mockRecommendation,
          'user2',
          'Second request'
        )
      ).rejects.toThrow('Approval request already exists for recommendation rec-12345');
    });
  });

  describe('approveRecommendation', () => {
    it('should approve a recommendation', async () => {
      // First create an approval request
      const approvalRequest = await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );

      const approvedRequest = await recommendationManager.approveRecommendation(
        mockRecommendation.id,
        'approver',
        'Looks good'
      );

      expect(approvedRequest.status).toBe('approved');
      expect(approvedRequest.approvedBy).toBe('approver');
      expect(approvedRequest.approvalReason).toBe('Looks good');
      expect(approvedRequest.approvedAt).toBeDefined();
    });

    it('should reject approval if request does not exist', async () => {
      await expect(
        recommendationManager.approveRecommendation(
          'non-existent',
          'approver',
          'Approval'
        )
      ).rejects.toThrow('No pending approval request found for recommendation non-existent');
    });

    it('should reject approval of already processed requests', async () => {
      // Create and approve a request
      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );
      await recommendationManager.approveRecommendation(
        mockRecommendation.id,
        'approver1',
        'First approval'
      );

      // Try to approve again
      await expect(
        recommendationManager.approveRecommendation(
          mockRecommendation.id,
          'approver2',
          'Second approval'
        )
      ).rejects.toThrow('Approval request for recommendation rec-12345 is not pending');
    });
  });

  describe('rejectRecommendation', () => {
    it('should reject a recommendation', async () => {
      // First create an approval request
      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );

      const rejectedRequest = await recommendationManager.rejectRecommendation(
        mockRecommendation.id,
        'reviewer',
        'Not suitable at this time'
      );

      expect(rejectedRequest.status).toBe('rejected');
      expect(rejectedRequest.rejectedBy).toBe('reviewer');
      expect(rejectedRequest.rejectionReason).toBe('Not suitable at this time');
      expect(rejectedRequest.rejectedAt).toBeDefined();
    });
  });

  describe('executeRecommendation', () => {
    it('should execute an approved recommendation', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);
      mockClient.updateOceanCluster.mockResolvedValue({
        ...mockCluster,
        strategy: { spotPercentage: 80 },
      });

      // Create and approve recommendation
      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );
      await recommendationManager.approveRecommendation(
        mockRecommendation.id,
        'approver',
        'Approved'
      );

      const execution = await recommendationManager.executeRecommendation(
        mockRecommendation.id,
        'executor'
      );

      expect(execution).toBeDefined();
      expect(execution.id).toMatch(/^exec-\d+/);
      expect(execution.recommendationId).toBe(mockRecommendation.id);
      expect(execution.executedBy).toBe('executor');
      expect(execution.status).toBe('completed');
      expect(execution.steps).toHaveLength(1);
      expect(execution.steps[0].status).toBe('completed');

      expect(mockClient.updateOceanCluster).toHaveBeenCalledWith('o-12345', {
        strategy: { spotPercentage: 80 },
      });
    });

    it('should not execute unapproved recommendations', async () => {
      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );

      await expect(
        recommendationManager.executeRecommendation(
          mockRecommendation.id,
          'executor'
        )
      ).rejects.toThrow('Recommendation rec-12345 is not approved for execution');
    });

    it('should handle execution errors', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);
      mockClient.updateOceanCluster.mockRejectedValue(new Error('API Error'));

      // Create and approve recommendation
      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );
      await recommendationManager.approveRecommendation(
        mockRecommendation.id,
        'approver',
        'Approved'
      );

      const execution = await recommendationManager.executeRecommendation(
        mockRecommendation.id,
        'executor'
      );

      expect(execution.status).toBe('failed');
      expect(execution.steps[0].status).toBe('failed');
      expect(execution.steps[0].error).toContain('API Error');
    });

    it('should create rollback plan on execution', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);
      mockClient.updateOceanCluster.mockResolvedValue({
        ...mockCluster,
        strategy: { spotPercentage: 80 },
      });

      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );
      await recommendationManager.approveRecommendation(
        mockRecommendation.id,
        'approver',
        'Approved'
      );

      const execution = await recommendationManager.executeRecommendation(
        mockRecommendation.id,
        'executor'
      );

      expect(execution.rollbackPlan).toBeDefined();
      expect(execution.rollbackPlan!.steps).toHaveLength(1);
      expect(execution.rollbackPlan!.steps[0].action).toBe('update-cluster');
      expect(execution.rollbackPlan!.steps[0].originalValue).toBe('50');
    });
  });

  describe('rollbackExecution', () => {
    it('should rollback a completed execution', async () => {
      mockClient.getOceanCluster.mockResolvedValue({
        ...mockCluster,
        strategy: { spotPercentage: 80 },
      });
      mockClient.updateOceanCluster.mockResolvedValue({
        ...mockCluster,
        strategy: { spotPercentage: 50 },
      });

      // Setup: execute a recommendation
      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );
      await recommendationManager.approveRecommendation(
        mockRecommendation.id,
        'approver',
        'Approved'
      );
      const execution = await recommendationManager.executeRecommendation(
        mockRecommendation.id,
        'executor'
      );

      // Rollback
      const rollbackExecution = await recommendationManager.rollbackExecution(
        execution.id,
        'rollback-user',
        'Rolling back due to issues'
      );

      expect(rollbackExecution).toBeDefined();
      expect(rollbackExecution.status).toBe('completed');
      expect(mockClient.updateOceanCluster).toHaveBeenLastCalledWith('o-12345', {
        strategy: { spotPercentage: 50 },
      });
    });

    it('should not rollback executions without rollback plan', async () => {
      const executionWithoutRollback = {
        id: 'exec-no-rollback',
        recommendationId: 'rec-12345',
        status: 'completed' as const,
        executedBy: 'executor',
        executedAt: new Date(),
        steps: [],
        rollbackPlan: null,
      };

      // Mock the getExecution method to return execution without rollback plan
      (recommendationManager as any).executions = new Map([
        [executionWithoutRollback.id, executionWithoutRollback],
      ]);

      await expect(
        recommendationManager.rollbackExecution(
          executionWithoutRollback.id,
          'user',
          'reason'
        )
      ).rejects.toThrow('No rollback plan available for execution exec-no-rollback');
    });
  });

  describe('getPendingApprovals', () => {
    it('should return pending approval requests for a cluster', async () => {
      await recommendationManager.requestApproval(
        mockRecommendation,
        'user1',
        'Request 1'
      );

      const anotherRecommendation = {
        ...mockRecommendation,
        id: 'rec-67890',
      };
      await recommendationManager.requestApproval(
        anotherRecommendation,
        'user2',
        'Request 2'
      );

      const pendingApprovals = await recommendationManager.getPendingApprovals('o-12345');

      expect(pendingApprovals).toHaveLength(2);
      expect(pendingApprovals[0].status).toBe('pending');
      expect(pendingApprovals[1].status).toBe('pending');
    });

    it('should not return approved or rejected requests', async () => {
      await recommendationManager.requestApproval(
        mockRecommendation,
        'user1',
        'Request 1'
      );
      await recommendationManager.approveRecommendation(
        mockRecommendation.id,
        'approver',
        'Approved'
      );

      const pendingApprovals = await recommendationManager.getPendingApprovals('o-12345');

      expect(pendingApprovals).toHaveLength(0);
    });
  });

  describe('getExecutionHistory', () => {
    it('should return execution history for a cluster', async () => {
      mockClient.getOceanCluster.mockResolvedValue(mockCluster);
      mockClient.updateOceanCluster.mockResolvedValue({
        ...mockCluster,
        strategy: { spotPercentage: 80 },
      });

      // Execute a recommendation
      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );
      await recommendationManager.approveRecommendation(
        mockRecommendation.id,
        'approver',
        'Approved'
      );
      await recommendationManager.executeRecommendation(
        mockRecommendation.id,
        'executor'
      );

      const history = await recommendationManager.getExecutionHistory('o-12345');

      expect(history).toHaveLength(1);
      expect(history[0].recommendationId).toBe(mockRecommendation.id);
      expect(history[0].executedBy).toBe('executor');
    });
  });

  describe('notification handling', () => {
    it('should send notifications for approval requests', async () => {
      const notificationSpy = jest.spyOn(mockLogger, 'info');

      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing notifications'
      );

      expect(notificationSpy).toHaveBeenCalledWith(
        expect.stringContaining('Approval request created'),
        expect.objectContaining({
          recommendationId: mockRecommendation.id,
          requestedBy: 'requester',
        })
      );
    });

    it('should send notifications for approvals', async () => {
      const notificationSpy = jest.spyOn(mockLogger, 'info');

      await recommendationManager.requestApproval(
        mockRecommendation,
        'requester',
        'Testing'
      );
      await recommendationManager.approveRecommendation(
        mockRecommendation.id,
        'approver',
        'Approved'
      );

      expect(notificationSpy).toHaveBeenCalledWith(
        expect.stringContaining('Recommendation approved'),
        expect.objectContaining({
          recommendationId: mockRecommendation.id,
          approvedBy: 'approver',
        })
      );
    });
  });

  describe('risk assessment', () => {
    it('should assess risk for recommendations', async () => {
      const riskAssessment = await recommendationManager.assessRisk(mockRecommendation);

      expect(riskAssessment).toBeDefined();
      expect(['low', 'medium', 'high']).toContain(riskAssessment.riskLevel);
      expect(riskAssessment.factors).toBeDefined();
      expect(Array.isArray(riskAssessment.factors)).toBe(true);
      expect(riskAssessment.estimatedDuration).toBeGreaterThan(0);
    });

    it('should mark capacity changes as high risk', async () => {
      const capacityRecommendation = {
        ...mockRecommendation,
        category: 'capacity' as const,
        changes: [
          {
            field: 'capacity.maximum',
            currentValue: '20',
            proposedValue: '5',
            reason: 'Reduce maximum capacity',
          },
        ],
      };

      const riskAssessment = await recommendationManager.assessRisk(capacityRecommendation);

      expect(riskAssessment.riskLevel).toBe('high');
      expect(riskAssessment.factors).toContain('Capacity reduction may impact workloads');
    });
  });

  describe('error handling and validation', () => {
    it('should validate recommendation IDs', async () => {
      await expect(
        recommendationManager.approveRecommendation(
          '',
          'approver',
          'Empty ID'
        )
      ).rejects.toThrow('Recommendation ID is required');
    });

    it('should validate user information', async () => {
      await expect(
        recommendationManager.requestApproval(
          mockRecommendation,
          '',
          'Testing'
        )
      ).rejects.toThrow('Requester information is required');
    });

    it('should handle concurrent approval requests', async () => {
      // Start two approval requests simultaneously
      const promise1 = recommendationManager.requestApproval(
        mockRecommendation,
        'user1',
        'Request 1'
      );
      const promise2 = recommendationManager.requestApproval(
        mockRecommendation,
        'user2',
        'Request 2'
      );

      const results = await Promise.allSettled([promise1, promise2]);

      // One should succeed, one should fail
      const successful = results.filter(r => r.status === 'fulfilled');
      const failed = results.filter(r => r.status === 'rejected');

      expect(successful).toHaveLength(1);
      expect(failed).toHaveLength(1);
    });
  });
});