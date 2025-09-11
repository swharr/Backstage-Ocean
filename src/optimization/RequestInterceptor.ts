import { Logger } from 'winston';
import { SpotOceanClient, OceanCluster, LaunchSpec, ElastigroupConfig } from '../client/SpotOceanClient';
import { ResourceOptimizer, OptimizationResult } from './ResourceOptimizer';
import { OptimizationPolicyManager } from './OptimizationPolicies';

export interface InterceptorConfig {
  enableInterception: boolean;
  enableAutoApproval: boolean;
  webhookUrl?: string;
  slackChannel?: string;
  emailNotifications?: string[];
  bypassUsers?: string[];
  bypassServiceAccounts?: string[];
}

export interface RequestContext {
  userId?: string;
  serviceAccount?: string;
  requestId: string;
  timestamp: Date;
  sourceIp?: string;
  userAgent?: string;
  pipelineContext?: {
    buildNumber?: string;
    jobName?: string;
    branchName?: string;
    commitSha?: string;
    repository?: string;
  };
  kubernetesContext?: {
    namespace?: string;
    labels?: Record<string, string>;
    annotations?: Record<string, string>;
  };
}

export interface InterceptionResult {
  intercepted: boolean;
  optimizationResult?: OptimizationResult;
  bypassReason?: string;
  approved: boolean;
  appliedConfig: OceanCluster | LaunchSpec | ElastigroupConfig;
  notifications: NotificationEvent[];
}

export interface NotificationEvent {
  type: 'optimization_applied' | 'optimization_rejected' | 'approval_required' | 'bypass_used';
  severity: 'info' | 'warning' | 'error';
  message: string;
  metadata: Record<string, any>;
  recipients: string[];
}

export class ResourceRequestInterceptor {
  // private readonly _client: SpotOceanClient;
  private readonly optimizer: ResourceOptimizer;
  // private readonly _policyManager: OptimizationPolicyManager;
  private readonly logger: Logger;
  private readonly config: InterceptorConfig;

  constructor(
    _client: SpotOceanClient,
    optimizer: ResourceOptimizer,
    _policyManager: OptimizationPolicyManager,
    logger: Logger,
    config: InterceptorConfig
  ) {
    // this._client = client;
    this.optimizer = optimizer;
    // this._policyManager = policyManager;
    this.logger = logger;
    this.config = config;
  }

  async interceptOceanClusterRequest(
    cluster: OceanCluster,
    requestContext: RequestContext
  ): Promise<InterceptionResult> {
    if (!this.config.enableInterception) {
      return {
        intercepted: false,
        approved: true,
        appliedConfig: cluster,
        notifications: [],
      };
    }

    // Check for bypass conditions
    const bypassReason = this.checkBypassConditions(requestContext);
    if (bypassReason) {
      return {
        intercepted: true,
        bypassReason,
        approved: true,
        appliedConfig: cluster,
        notifications: [{
          type: 'bypass_used',
          severity: 'warning',
          message: `Resource request bypassed: ${bypassReason}`,
          metadata: { clusterId: cluster.id, requestContext },
          recipients: this.config.emailNotifications || [],
        }],
      };
    }

    // Detect environment context
    const environmentContext = await this.optimizer.detectEnvironment({
      branchName: requestContext.pipelineContext?.branchName,
      pipelineName: requestContext.pipelineContext?.jobName,
      commitSha: requestContext.pipelineContext?.commitSha,
      labels: requestContext.kubernetesContext?.labels,
      namespace: requestContext.kubernetesContext?.namespace,
    });

    // Apply optimization
    const optimizationResult = await this.optimizer.optimizeOceanCluster(cluster, environmentContext);
    
    const notifications: NotificationEvent[] = [];
    let appliedConfig = cluster;
    let approved = true;

    if (optimizationResult.changes.length > 0) {
      if (optimizationResult.requiresApproval) {
        approved = await this.handleApprovalWorkflow(optimizationResult, requestContext);
        
        notifications.push({
          type: 'approval_required',
          severity: 'info',
          message: `Approval ${approved ? 'granted' : 'required'} for Ocean cluster ${cluster.name} optimization`,
          metadata: {
            environment: environmentContext.environment,
            estimatedSavings: optimizationResult.estimatedSavings,
            changes: optimizationResult.changes,
          },
          recipients: this.config.emailNotifications || [],
        });
      }

      if (approved && optimizationResult.applied) {
        appliedConfig = optimizationResult.optimizedConfig as OceanCluster;
        
        notifications.push({
          type: 'optimization_applied',
          severity: 'info',
          message: `Ocean cluster ${cluster.name} automatically optimized for ${environmentContext.environment}`,
          metadata: {
            originalConfig: cluster,
            optimizedConfig: appliedConfig,
            estimatedSavings: optimizationResult.estimatedSavings,
            changes: optimizationResult.changes,
          },
          recipients: this.config.emailNotifications || [],
        });

        this.logger.info(`Optimization applied to Ocean cluster ${cluster.name}`, {
          environment: environmentContext.environment,
          changes: optimizationResult.changes.length,
          estimatedSavings: optimizationResult.estimatedSavings,
        });
      } else if (!approved) {
        notifications.push({
          type: 'optimization_rejected',
          severity: 'warning',
          message: `Ocean cluster ${cluster.name} optimization rejected, using original configuration`,
          metadata: {
            environment: environmentContext.environment,
            rejectedChanges: optimizationResult.changes,
          },
          recipients: this.config.emailNotifications || [],
        });
      }
    }

    return {
      intercepted: true,
      optimizationResult,
      approved,
      appliedConfig,
      notifications,
    };
  }

  async interceptLaunchSpecRequest(
    launchSpec: LaunchSpec,
    requestContext: RequestContext
  ): Promise<InterceptionResult> {
    if (!this.config.enableInterception) {
      return {
        intercepted: false,
        approved: true,
        appliedConfig: launchSpec,
        notifications: [],
      };
    }

    const bypassReason = this.checkBypassConditions(requestContext);
    if (bypassReason) {
      return {
        intercepted: true,
        bypassReason,
        approved: true,
        appliedConfig: launchSpec,
        notifications: [{
          type: 'bypass_used',
          severity: 'warning',
          message: `Launch spec request bypassed: ${bypassReason}`,
          metadata: { launchSpecId: launchSpec.id, requestContext },
          recipients: this.config.emailNotifications || [],
        }],
      };
    }

    const environmentContext = await this.optimizer.detectEnvironment({
      branchName: requestContext.pipelineContext?.branchName,
      pipelineName: requestContext.pipelineContext?.jobName,
      commitSha: requestContext.pipelineContext?.commitSha,
      labels: requestContext.kubernetesContext?.labels,
      namespace: requestContext.kubernetesContext?.namespace,
    });

    const optimizationResult = await this.optimizer.optimizeLaunchSpec(launchSpec, environmentContext);
    
    const notifications: NotificationEvent[] = [];
    let appliedConfig = launchSpec;
    let approved = true;

    if (optimizationResult.changes.length > 0) {
      if (optimizationResult.requiresApproval) {
        approved = await this.handleApprovalWorkflow(optimizationResult, requestContext);
      }

      if (approved && optimizationResult.applied) {
        appliedConfig = optimizationResult.optimizedConfig as LaunchSpec;
        
        notifications.push({
          type: 'optimization_applied',
          severity: 'info',
          message: `Launch spec ${launchSpec.name} optimized for ${environmentContext.environment}`,
          metadata: {
            originalConfig: launchSpec,
            optimizedConfig: appliedConfig,
            estimatedSavings: optimizationResult.estimatedSavings,
            changes: optimizationResult.changes,
          },
          recipients: this.config.emailNotifications || [],
        });
      }
    }

    return {
      intercepted: true,
      optimizationResult,
      approved,
      appliedConfig,
      notifications,
    };
  }

  async interceptElastigroupRequest(
    elastigroup: ElastigroupConfig,
    requestContext: RequestContext
  ): Promise<InterceptionResult> {
    if (!this.config.enableInterception) {
      return {
        intercepted: false,
        approved: true,
        appliedConfig: elastigroup,
        notifications: [],
      };
    }

    const bypassReason = this.checkBypassConditions(requestContext);
    if (bypassReason) {
      return {
        intercepted: true,
        bypassReason,
        approved: true,
        appliedConfig: elastigroup,
        notifications: [{
          type: 'bypass_used',
          severity: 'warning',
          message: `Elastigroup request bypassed: ${bypassReason}`,
          metadata: { elastigroupId: elastigroup.id, requestContext },
          recipients: this.config.emailNotifications || [],
        }],
      };
    }

    const environmentContext = await this.optimizer.detectEnvironment({
      branchName: requestContext.pipelineContext?.branchName,
      pipelineName: requestContext.pipelineContext?.jobName,
      commitSha: requestContext.pipelineContext?.commitSha,
      labels: requestContext.kubernetesContext?.labels,
      namespace: requestContext.kubernetesContext?.namespace,
    });

    const optimizationResult = await this.optimizer.optimizeElastigroup(elastigroup, environmentContext);
    
    const notifications: NotificationEvent[] = [];
    let appliedConfig = elastigroup;
    let approved = true;

    if (optimizationResult.changes.length > 0) {
      if (optimizationResult.requiresApproval) {
        approved = await this.handleApprovalWorkflow(optimizationResult, requestContext);
      }

      if (approved && optimizationResult.applied) {
        appliedConfig = optimizationResult.optimizedConfig as ElastigroupConfig;
        
        notifications.push({
          type: 'optimization_applied',
          severity: 'info',
          message: `Elastigroup ${elastigroup.name} optimized for ${environmentContext.environment}`,
          metadata: {
            originalConfig: elastigroup,
            optimizedConfig: appliedConfig,
            estimatedSavings: optimizationResult.estimatedSavings,
            changes: optimizationResult.changes,
          },
          recipients: this.config.emailNotifications || [],
        });
      }
    }

    return {
      intercepted: true,
      optimizationResult,
      approved,
      appliedConfig,
      notifications,
    };
  }

  private checkBypassConditions(requestContext: RequestContext): string | null {
    // Check if user is in bypass list
    if (requestContext.userId && this.config.bypassUsers?.includes(requestContext.userId)) {
      return `User ${requestContext.userId} is in bypass list`;
    }

    // Check if service account is in bypass list
    if (requestContext.serviceAccount && this.config.bypassServiceAccounts?.includes(requestContext.serviceAccount)) {
      return `Service account ${requestContext.serviceAccount} is in bypass list`;
    }

    // Check for emergency bypass annotation/label
    if (requestContext.kubernetesContext?.labels?.['spot-optimizer/bypass'] === 'true') {
      return 'Emergency bypass annotation found';
    }

    if (requestContext.kubernetesContext?.annotations?.['spot-optimizer/bypass-reason']) {
      return `Bypass requested: ${requestContext.kubernetesContext.annotations['spot-optimizer/bypass-reason']}`;
    }

    return null;
  }

  private async handleApprovalWorkflow(
    optimizationResult: OptimizationResult,
    requestContext: RequestContext
  ): Promise<boolean> {
    if (this.config.enableAutoApproval) {
      // Check if auto-approval criteria are met
      const autoApprovalCriteria = this.checkAutoApprovalCriteria(optimizationResult, requestContext);
      if (autoApprovalCriteria.approved) {
        this.logger.info(`Auto-approved optimization`, {
          reason: autoApprovalCriteria.reason,
          requestId: requestContext.requestId,
        });
        return true;
      }
    }

    // Create approval request
    const approvalRequestId = await this.optimizer.createApprovalRequest(optimizationResult);
    optimizationResult.approvalRequestId = approvalRequestId;
    optimizationResult.approvalStatus = 'pending';

    // Send notifications
    await this.sendApprovalNotifications(optimizationResult, requestContext, approvalRequestId);

    // For this example, we'll return false (requires manual approval)
    // In a real implementation, you'd integrate with your approval system
    return false;
  }

  private checkAutoApprovalCriteria(
    optimizationResult: OptimizationResult,
    requestContext: RequestContext
  ): { approved: boolean; reason: string } {
    // Auto-approve if savings are significant and environment is non-prod
    if (optimizationResult.environment.environment !== 'prod' && 
        optimizationResult.estimatedSavings.costReductionPercent > 20) {
      return {
        approved: true,
        reason: `High cost savings (${optimizationResult.estimatedSavings.costReductionPercent}%) in non-production environment`,
      };
    }

    // Auto-approve if only minor changes for dev environment
    if (optimizationResult.environment.environment === 'dev' && 
        optimizationResult.changes.length <= 2) {
      return {
        approved: true,
        reason: 'Minor optimizations in development environment',
      };
    }

    // Auto-approve if trusted service account
    if (requestContext.serviceAccount?.startsWith('system:') ||
        requestContext.serviceAccount?.includes('terraform') ||
        requestContext.serviceAccount?.includes('automation')) {
      return {
        approved: true,
        reason: 'Request from trusted automation service account',
      };
    }

    return {
      approved: false,
      reason: 'Requires manual approval',
    };
  }

  private async sendApprovalNotifications(
    optimizationResult: OptimizationResult,
    requestContext: RequestContext,
    approvalRequestId: string
  ): Promise<void> {
    // Send webhook notification
    if (this.config.webhookUrl) {
      try {
        const payload = {
          approvalRequestId,
          environment: optimizationResult.environment.environment,
          resourceType: optimizationResult.originalConfig.id,
          estimatedSavings: optimizationResult.estimatedSavings,
          changes: optimizationResult.changes,
          requestContext,
        };

        // In a real implementation, you'd send an HTTP request to the webhook
        this.logger.info(`Would send webhook to ${this.config.webhookUrl}`, payload);
      } catch (error) {
        this.logger.error('Failed to send webhook notification', error);
      }
    }

    // Send Slack notification
    if (this.config.slackChannel) {
      try {
        const message = this.formatSlackMessage(optimizationResult, requestContext, approvalRequestId);
        // In a real implementation, you'd send to Slack API
        this.logger.info(`Would send Slack message to ${this.config.slackChannel}`, { message });
      } catch (error) {
        this.logger.error('Failed to send Slack notification', error);
      }
    }
  }

  private formatSlackMessage(
    optimizationResult: OptimizationResult,
    requestContext: RequestContext,
    approvalRequestId: string
  ): string {
    const savings = optimizationResult.estimatedSavings;
    const env = optimizationResult.environment.environment;
    
    return `
🔧 *Resource Optimization Approval Required*

*Request ID:* ${approvalRequestId}
*Environment:* ${env}
*Resource:* ${optimizationResult.originalConfig.name || optimizationResult.originalConfig.id}
*Estimated Savings:* ${savings.costReductionPercent}% ($${savings.monthlySavingsUsd}/month)

*Changes:*
${optimizationResult.changes.map(change => `• ${change.field}: ${change.reason}`).join('\n')}

*Requested by:* ${requestContext.userId || requestContext.serviceAccount || 'Unknown'}
*Pipeline:* ${requestContext.pipelineContext?.jobName || 'N/A'}
*Branch:* ${requestContext.pipelineContext?.branchName || 'N/A'}
    `.trim();
  }

  async getInterceptionStats(_timeRange: { start: Date; end: Date }): Promise<{
    totalInterceptions: number;
    optimizationsApplied: number;
    optimizationsRejected: number;
    totalSavings: number;
    byEnvironment: Record<string, number>;
    byResourceType: Record<string, number>;
  }> {
    // In a real implementation, you'd query your database/metrics store
    // For now, return mock data
    return {
      totalInterceptions: 150,
      optimizationsApplied: 120,
      optimizationsRejected: 30,
      totalSavings: 15000,
      byEnvironment: {
        dev: 80,
        test: 40,
        staging: 25,
        prod: 5,
      },
      byResourceType: {
        'ocean-cluster': 60,
        'launch-spec': 70,
        'elastigroup': 20,
      },
    };
  }
}