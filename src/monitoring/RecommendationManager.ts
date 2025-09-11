import { SpotOceanClient } from '../client/SpotOceanClient';
import { ClusterMonitor, ClusterRecommendation } from './ClusterMonitor';
import { Logger } from 'winston';

export interface ApprovalRequest {
  id: string;
  recommendationId: string;
  clusterId: string;
  requestedBy: string;
  requestedAt: Date;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  approver?: string;
  approvedAt?: Date;
  rejectionReason?: string;
  expiresAt: Date;
  metadata: {
    recommendation: ClusterRecommendation;
    impact: {
      riskLevel: 'low' | 'medium' | 'high';
      estimatedDuration: number; // minutes
      rollbackPlan: string[];
    };
  };
}

export interface ChangeExecution {
  id: string;
  recommendationId: string;
  approvalId: string;
  clusterId: string;
  status: 'pending' | 'in-progress' | 'completed' | 'failed' | 'rolled-back';
  startedAt?: Date;
  completedAt?: Date;
  executedBy: string;
  steps: Array<{
    step: string;
    status: 'pending' | 'in-progress' | 'completed' | 'failed';
    startedAt?: Date;
    completedAt?: Date;
    output?: string;
    error?: string;
  }>;
  rollback?: {
    reason: string;
    initiatedAt: Date;
    completedAt?: Date;
    steps: string[];
  };
}

export interface NotificationConfig {
  email?: {
    enabled: boolean;
    recipients: string[];
    templates: {
      approvalRequired: string;
      approved: string;
      rejected: string;
      executed: string;
      failed: string;
    };
  };
  slack?: {
    enabled: boolean;
    channel: string;
    webhook: string;
  };
  webhook?: {
    enabled: boolean;
    url: string;
    headers?: Record<string, string>;
  };
}

export class RecommendationManager {
  // private readonly _client: SpotOceanClient;
  private readonly monitor: ClusterMonitor;
  private readonly logger: Logger;
  private readonly notifications: NotificationConfig;
  
  private approvalRequests = new Map<string, ApprovalRequest>();
  private changeExecutions = new Map<string, ChangeExecution>();

  constructor(
    _client: SpotOceanClient,
    monitor: ClusterMonitor,
    logger: Logger,
    notifications: NotificationConfig = {}
  ) {
    // this._client = client;
    this.monitor = monitor;
    this.logger = logger;
    this.notifications = notifications;
  }

  async requestApproval(
    recommendationId: string,
    requestedBy: string,
    clusterId: string
  ): Promise<ApprovalRequest> {
    try {
      const recommendations = await this.monitor.generateRecommendations(clusterId);
      const recommendation = recommendations.find(r => r.id === recommendationId);
      
      if (!recommendation) {
        throw new Error(`Recommendation ${recommendationId} not found`);
      }

      const approvalId = `approval-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const expiresAt = new Date(Date.now() + (recommendation.approval?.required ? 7 : 1) * 24 * 60 * 60 * 1000);

      const approvalRequest: ApprovalRequest = {
        id: approvalId,
        recommendationId,
        clusterId,
        requestedBy,
        requestedAt: new Date(),
        status: 'pending',
        expiresAt,
        metadata: {
          recommendation,
          impact: {
            riskLevel: this.assessRiskLevel(recommendation),
            estimatedDuration: this.estimateDuration(recommendation),
            rollbackPlan: this.generateRollbackPlan(recommendation),
          },
        },
      };

      this.approvalRequests.set(approvalId, approvalRequest);

      // Send notifications
      await this.sendApprovalNotification(approvalRequest);

      this.logger.info(`Approval request created: ${approvalId} for recommendation ${recommendationId}`);
      return approvalRequest;
    } catch (error) {
      this.logger.error(`Failed to create approval request for recommendation ${recommendationId}`, error);
      throw error;
    }
  }

  async approveRecommendation(
    approvalId: string,
    approver: string,
    autoExecute: boolean = false
  ): Promise<ApprovalRequest> {
    const approval = this.approvalRequests.get(approvalId);
    if (!approval) {
      throw new Error(`Approval request ${approvalId} not found`);
    }

    if (approval.status !== 'pending') {
      throw new Error(`Approval request ${approvalId} is not pending (status: ${approval.status})`);
    }

    if (new Date() > approval.expiresAt) {
      approval.status = 'expired';
      throw new Error(`Approval request ${approvalId} has expired`);
    }

    approval.status = 'approved';
    approval.approver = approver;
    approval.approvedAt = new Date();

    this.approvalRequests.set(approvalId, approval);

    // Send approval notification
    await this.sendApprovalNotification(approval);

    // Auto-execute if requested and recommendation is automatable
    if (autoExecute && approval.metadata.recommendation.metadata.automatable) {
      await this.executeRecommendation(approvalId, approver);
    }

    this.logger.info(`Approval granted: ${approvalId} by ${approver}`);
    return approval;
  }

  async rejectRecommendation(
    approvalId: string,
    approver: string,
    reason: string
  ): Promise<ApprovalRequest> {
    const approval = this.approvalRequests.get(approvalId);
    if (!approval) {
      throw new Error(`Approval request ${approvalId} not found`);
    }

    if (approval.status !== 'pending') {
      throw new Error(`Approval request ${approvalId} is not pending (status: ${approval.status})`);
    }

    approval.status = 'rejected';
    approval.approver = approver;
    approval.approvedAt = new Date();
    approval.rejectionReason = reason;

    this.approvalRequests.set(approvalId, approval);

    // Send rejection notification
    await this.sendApprovalNotification(approval);

    this.logger.info(`Approval rejected: ${approvalId} by ${approver}, reason: ${reason}`);
    return approval;
  }

  async executeRecommendation(
    approvalId: string,
    executedBy: string
  ): Promise<ChangeExecution> {
    const approval = this.approvalRequests.get(approvalId);
    if (!approval) {
      throw new Error(`Approval request ${approvalId} not found`);
    }

    if (approval.status !== 'approved') {
      throw new Error(`Cannot execute recommendation: approval status is ${approval.status}`);
    }

    const executionId = `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const recommendation = approval.metadata.recommendation;

    const execution: ChangeExecution = {
      id: executionId,
      recommendationId: recommendation.id,
      approvalId,
      clusterId: recommendation.clusterId,
      status: 'pending',
      executedBy,
      steps: recommendation.recommendation.steps.map(step => ({
        step,
        status: 'pending',
      })),
    };

    this.changeExecutions.set(executionId, execution);

    // Start execution
    try {
      execution.status = 'in-progress';
      execution.startedAt = new Date();
      this.changeExecutions.set(executionId, execution);

      await this.sendExecutionNotification(execution, 'started');

      // Execute each step
      for (let i = 0; i < execution.steps.length; i++) {
        const step = execution.steps[i];
        
        try {
          step.status = 'in-progress';
          step.startedAt = new Date();
          
          // Execute the step
          const result = await this.executeStep(recommendation, step.step, i);
          
          step.status = 'completed';
          step.completedAt = new Date();
          step.output = result;
          
          this.changeExecutions.set(executionId, execution);
          
        } catch (stepError) {
          step.status = 'failed';
          step.completedAt = new Date();
          step.error = stepError instanceof Error ? stepError.message : String(stepError);
          
          // Mark execution as failed
          execution.status = 'failed';
          execution.completedAt = new Date();
          this.changeExecutions.set(executionId, execution);
          
          await this.sendExecutionNotification(execution, 'failed');
          
          this.logger.error(`Step failed during execution ${executionId}: ${step.step}`, stepError);
          throw stepError;
        }
      }

      // All steps completed successfully
      execution.status = 'completed';
      execution.completedAt = new Date();
      this.changeExecutions.set(executionId, execution);

      await this.sendExecutionNotification(execution, 'completed');

      this.logger.info(`Recommendation execution completed: ${executionId}`);
      return execution;

    } catch (error) {
      execution.status = 'failed';
      execution.completedAt = new Date();
      this.changeExecutions.set(executionId, execution);

      this.logger.error(`Failed to execute recommendation ${recommendation.id}`, error);
      throw error;
    }
  }

  async rollbackExecution(
    executionId: string,
    reason: string,
    _initiatedBy: string
  ): Promise<ChangeExecution> {
    const execution = this.changeExecutions.get(executionId);
    if (!execution) {
      throw new Error(`Execution ${executionId} not found`);
    }

    if (!execution.rollback && execution.status !== 'completed' && execution.status !== 'failed') {
      throw new Error(`Cannot rollback execution ${executionId}: status is ${execution.status}`);
    }

    const approval = this.approvalRequests.get(execution.approvalId!);
    const rollbackSteps = approval?.metadata.impact.rollbackPlan || [
      'Create cluster snapshot',
      'Revert configuration changes',
      'Validate cluster health',
      'Confirm rollback completion',
    ];

    execution.rollback = {
      reason,
      initiatedAt: new Date(),
      steps: rollbackSteps,
    };

    try {
      // Execute rollback steps
      for (const rollbackStep of rollbackSteps) {
        await this.executeRollbackStep(execution, rollbackStep);
      }

      execution.rollback.completedAt = new Date();
      execution.status = 'rolled-back';
      this.changeExecutions.set(executionId, execution);

      await this.sendExecutionNotification(execution, 'rolled-back');

      this.logger.info(`Execution rolled back: ${executionId}, reason: ${reason}`);
      return execution;

    } catch (error) {
      this.logger.error(`Failed to rollback execution ${executionId}`, error);
      throw error;
    }
  }

  // Getters for current state
  getApprovalRequests(clusterId?: string): ApprovalRequest[] {
    const requests = Array.from(this.approvalRequests.values());
    return clusterId ? requests.filter(r => r.clusterId === clusterId) : requests;
  }

  getChangeExecutions(clusterId?: string): ChangeExecution[] {
    const executions = Array.from(this.changeExecutions.values());
    return clusterId ? executions.filter(e => e.clusterId === clusterId) : executions;
  }

  getPendingApprovals(clusterId?: string): ApprovalRequest[] {
    return this.getApprovalRequests(clusterId).filter(r => r.status === 'pending');
  }

  getActiveExecutions(clusterId?: string): ChangeExecution[] {
    return this.getChangeExecutions(clusterId).filter(e => 
      e.status === 'in-progress' || e.status === 'pending'
    );
  }

  // Private helper methods
  private assessRiskLevel(recommendation: ClusterRecommendation): 'low' | 'medium' | 'high' {
    if (recommendation.type === 'security-enhancement') return 'medium';
    if (recommendation.priority === 'critical') return 'high';
    if (recommendation.metadata.effort === 'high') return 'high';
    if (recommendation.metadata.reversible === false) return 'high';
    if (recommendation.type === 'capacity-adjustment') return 'medium';
    return 'low';
  }

  private estimateDuration(recommendation: ClusterRecommendation): number {
    switch (recommendation.metadata.effort) {
      case 'low': return 15; // 15 minutes
      case 'medium': return 45; // 45 minutes
      case 'high': return 120; // 2 hours
      default: return 30;
    }
  }

  private generateRollbackPlan(recommendation: ClusterRecommendation): string[] {
    const basePlan = [
      'Create configuration backup',
      'Revert changes',
      'Validate cluster health',
      'Confirm rollback success',
    ];

    switch (recommendation.type) {
      case 'cost-optimization':
        return [
          'Backup current cluster configuration',
          'Revert capacity changes',
          'Restore original instance types',
          'Validate all nodes are healthy',
        ];
      
      case 'capacity-adjustment':
        return [
          'Backup launch specifications',
          'Revert headroom configuration',
          'Restore original capacity limits',
          'Monitor scaling behavior',
        ];
      
      case 'performance-improvement':
        return [
          'Backup performance settings',
          'Revert scaling parameters',
          'Restore resource limits',
          'Validate performance metrics',
        ];
      
      default:
        return basePlan;
    }
  }

  private async executeStep(
    recommendation: ClusterRecommendation,
    step: string,
    stepIndex: number
  ): Promise<string> {
    // In a real implementation, this would integrate with the Spot Ocean API
    // and Kubernetes API to execute the actual changes
    
    this.logger.info(`Executing step ${stepIndex + 1}: ${step}`);
    
    // Simulate step execution with delay
    await new Promise(resolve => setTimeout(resolve, 2000 + Math.random() * 3000));
    
    // Mock step execution based on recommendation type
    switch (recommendation.type) {
      case 'cost-optimization':
        return this.executeCostOptimizationStep(step, recommendation);
      
      case 'capacity-adjustment':
        return this.executeCapacityAdjustmentStep(step, recommendation);
      
      case 'performance-improvement':
        return this.executePerformanceImprovementStep(step, recommendation);
      
      default:
        return `Executed: ${step}`;
    }
  }

  private async executeCostOptimizationStep(step: string, recommendation: ClusterRecommendation): Promise<string> {
    if (step.includes('capacity')) {
      // Update cluster capacity
      const newCapacity = recommendation.recommendation.recommendedConfig.targetCapacity;
      // await this.client.updateOceanCluster(recommendation.clusterId, { capacity: { target: newCapacity } });
      return `Updated cluster capacity to ${newCapacity} nodes`;
    }
    
    if (step.includes('spot')) {
      // Update spot percentage
      const spotPercentage = recommendation.recommendation.recommendedConfig.spotPercentage;
      // await this.client.updateOceanCluster(recommendation.clusterId, { strategy: { spotPercentage } });
      return `Updated spot percentage to ${spotPercentage}%`;
    }
    
    return `Cost optimization step completed: ${step}`;
  }

  private async executeCapacityAdjustmentStep(step: string, recommendation: ClusterRecommendation): Promise<string> {
    if (step.includes('headroom')) {
      // Update headroom configuration
      const headroom = recommendation.recommendation.recommendedConfig.recommended;
      return `Updated headroom configuration: CPU=${headroom.targetCpu}, Memory=${headroom.targetMemory}`;
    }
    
    return `Capacity adjustment step completed: ${step}`;
  }

  private async executePerformanceImprovementStep(step: string, recommendation: ClusterRecommendation): Promise<string> {
    if (step.includes('capacity')) {
      // Scale up cluster
      const newCapacity = recommendation.recommendation.recommendedConfig.targetCapacity;
      return `Scaled cluster to ${newCapacity} nodes`;
    }
    
    return `Performance improvement step completed: ${step}`;
  }

  private async executeRollbackStep(_execution: ChangeExecution, step: string): Promise<void> {
    this.logger.info(`Executing rollback step: ${step}`);
    
    // Simulate rollback execution
    await new Promise(resolve => setTimeout(resolve, 1000 + Math.random() * 2000));
    
    // In a real implementation, this would revert the specific changes
    // made during the original execution
  }

  private async sendApprovalNotification(approval: ApprovalRequest): Promise<void> {
    try {
      const recommendation = approval.metadata.recommendation;
      
      // Email notification
      if (this.notifications.email?.enabled) {
        const subject = approval.status === 'pending' 
          ? `Approval Required: ${recommendation.title}`
          : `Approval ${approval.status}: ${recommendation.title}`;
        
        const message = this.formatEmailMessage(approval);
        
        this.logger.info(`Would send email notification to ${this.notifications.email.recipients.join(', ')}`, {
          subject,
          message,
        });
      }

      // Slack notification
      if (this.notifications.slack?.enabled) {
        const slackMessage = this.formatSlackMessage(approval);
        this.logger.info(`Would send Slack notification to ${this.notifications.slack.channel}`, {
          message: slackMessage,
        });
      }

      // Webhook notification
      if (this.notifications.webhook?.enabled) {
        const payload = {
          type: 'approval_notification',
          approval,
          timestamp: new Date().toISOString(),
        };
        
        this.logger.info(`Would send webhook notification to ${this.notifications.webhook.url}`, payload);
      }
      
    } catch (error) {
      this.logger.error('Failed to send approval notification', error);
    }
  }

  private async sendExecutionNotification(execution: ChangeExecution, event: string): Promise<void> {
    try {
      const approval = this.approvalRequests.get(execution.approvalId);
      if (!approval) return;

      const recommendation = approval.metadata.recommendation;
      
      const message = `Recommendation execution ${event}: ${recommendation.title} (${execution.id})`;
      
      this.logger.info(`Execution notification: ${message}`, {
        executionId: execution.id,
        event,
        status: execution.status,
      });
      
    } catch (error) {
      this.logger.error('Failed to send execution notification', error);
    }
  }

  private formatEmailMessage(approval: ApprovalRequest): string {
    const recommendation = approval.metadata.recommendation;
    
    return `
Cluster: ${approval.clusterId}
Recommendation: ${recommendation.title}
Priority: ${recommendation.priority}
Type: ${recommendation.type}
Status: ${approval.status}

Description:
${recommendation.description}

Impact:
${JSON.stringify(recommendation.impact, null, 2)}

Risk Level: ${approval.metadata.impact.riskLevel}
Estimated Duration: ${approval.metadata.impact.estimatedDuration} minutes

${approval.status === 'pending' ? 'Approval required by: ' + approval.expiresAt.toISOString() : ''}
${approval.approver ? 'Approved by: ' + approval.approver : ''}
${approval.rejectionReason ? 'Rejection reason: ' + approval.rejectionReason : ''}
    `.trim();
  }

  private formatSlackMessage(approval: ApprovalRequest): string {
    const recommendation = approval.metadata.recommendation;
    const statusEmoji = {
      pending: '⏳',
      approved: '✅',
      rejected: '❌',
      expired: '⏰',
    };

    return `
${statusEmoji[approval.status]} *Recommendation ${approval.status.toUpperCase()}*

*Cluster:* ${approval.clusterId}
*Title:* ${recommendation.title}
*Priority:* ${recommendation.priority}
*Risk:* ${approval.metadata.impact.riskLevel}
*Duration:* ~${approval.metadata.impact.estimatedDuration} min

${approval.status === 'pending' ? `*Expires:* ${approval.expiresAt.toISOString()}` : ''}
${approval.approver ? `*${approval.status === 'approved' ? 'Approved' : 'Rejected'} by:* ${approval.approver}` : ''}
    `.trim();
  }

  // Cleanup expired approvals
  async cleanupExpiredApprovals(): Promise<number> {
    const now = new Date();
    let cleanedCount = 0;

    for (const [id, approval] of this.approvalRequests.entries()) {
      if (approval.status === 'pending' && now > approval.expiresAt) {
        approval.status = 'expired';
        this.approvalRequests.set(id, approval);
        cleanedCount++;
        
        this.logger.info(`Marked approval as expired: ${id}`);
      }
    }

    return cleanedCount;
  }
}