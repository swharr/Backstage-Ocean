import React, { useState, useEffect, FC } from 'react';
import {
  Grid,
  Card,
  CardContent,
  CardHeader,
  Typography,
  Box,
  Button,
  Chip,
  LinearProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider,
  IconButton,
  Tab,
  Tabs,
  Paper,
} from '@material-ui/core';
import {
  Refresh as RefreshIcon,
  CheckCircle as CheckIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Computer as ComputerIcon,
  Memory as MemoryIcon,
  Timeline as TimelineIcon,
} from '@material-ui/icons';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ChartTooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { ClusterMonitor } from '../monitoring/ClusterMonitor';
import { RecommendationManager } from '../monitoring/RecommendationManager';
import type { 
  ClusterMetrics, 
  ClusterHealth, 
  ClusterRecommendation,
  HeadroomMetrics,
} from '../monitoring/ClusterMonitor';

import type { ApprovalRequest } from '../monitoring/RecommendationManager';

interface ClusterStatusDashboardProps {
  clusterId: string;
  clusterMonitor: ClusterMonitor;
  recommendationManager: RecommendationManager;
  refreshInterval?: number;
}

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`cluster-tabpanel-${index}`}
      aria-labelledby={`cluster-tab-${index}`}
      {...other}
    >
      {value === index && <Box p={3}>{children}</Box>}
    </div>
  );
}

const HEALTH_COLORS = {
  excellent: '#4caf50',
  good: '#8bc34a',
  warning: '#ff9800',
  critical: '#f44336',
  unknown: '#9e9e9e',
};

const CHART_COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#00ff88'];

export const ClusterStatusDashboard: React.FC<ClusterStatusDashboardProps> = ({
  clusterId,
  clusterMonitor,
  recommendationManager,
  refreshInterval = 30000,
}) => {
  const [metrics, setMetrics] = useState<ClusterMetrics | null>(null);
  const [health, setHealth] = useState<ClusterHealth | null>(null);
  const [recommendations, setRecommendations] = useState<ClusterRecommendation[]>([]);
  const [headroom, setHeadroom] = useState<HeadroomMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTab, setSelectedTab] = useState(0);
  const [approvalDialog, setApprovalDialog] = useState<{
    open: boolean;
    recommendation: ClusterRecommendation | null;
  }>({ open: false, recommendation: null });
  const [_pendingApprovals, _setPendingApprovals] = useState<ApprovalRequest[]>([]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [metricsData, healthData, recommendationsData, headroomData, approvalsData] = await Promise.all([
        clusterMonitor.collectClusterMetrics(clusterId),
        clusterMonitor.getClusterHealth(clusterId),
        clusterMonitor.generateRecommendations(clusterId),
        clusterMonitor.getHeadroomMetrics(clusterId),
        recommendationManager.getPendingApprovals(clusterId),
      ]);

      setMetrics(metricsData);
      setHealth(healthData);
      setRecommendations(recommendationsData);
      setHeadroom(headroomData);
      setPendingApprovals(approvalsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error occurred');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, refreshInterval);
    return () => clearInterval(interval);
  }, [clusterId, refreshInterval]);

  const handleApproveRecommendation = async (recommendation: ClusterRecommendation) => {
    setApprovalDialog({ open: true, recommendation });
  };

  const confirmApproval = async () => {
    if (!approvalDialog.recommendation) return;

    try {
      await recommendationManager.approveRecommendation(
        approvalDialog.recommendation.id,
        'dashboard-user',
        'Approved via dashboard'
      );
      setApprovalDialog({ open: false, recommendation: null });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve recommendation');
    }
  };

  const getHealthIcon = (healthLevel: string) => {
    switch (healthLevel) {
      case 'excellent':
      case 'good':
        return <CheckIcon style={{ color: HEALTH_COLORS[healthLevel as keyof typeof HEALTH_COLORS] }} />;
      case 'warning':
        return <WarningIcon style={{ color: HEALTH_COLORS.warning }} />;
      case 'critical':
        return <ErrorIcon style={{ color: HEALTH_COLORS.critical }} />;
      default:
        return <WarningIcon style={{ color: HEALTH_COLORS.unknown }} />;
    }
  };

  const formatCurrency = (amount: number) => `$${amount.toFixed(2)}`;
  const formatPercentage = (value: number) => `${(value * 100).toFixed(1)}%`;

  if (loading && !metrics) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={400}>
        <LinearProgress style={{ width: '50%' }} />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" action={
        <Button color="inherit" size="small" onClick={loadData}>
          Retry
        </Button>
      }>
        {error}
      </Alert>
    );
  }

  return (
    <Box>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">Cluster Status Dashboard</Typography>
        <Box>
          <IconButton onClick={loadData} disabled={loading}>
            <RefreshIcon />
          </IconButton>
        </Box>
      </Box>

      {/* Health Overview Cards */}
      <Grid container spacing={3} style={{ marginBottom: '24px' }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Cluster Health
                  </Typography>
                  <Typography variant="h5">
                    {health?.overallHealth || 'Unknown'}
                  </Typography>
                </Box>
                {health && getHealthIcon(health.overallHealth)}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Active Nodes
                  </Typography>
                  <Typography variant="h5">
                    {metrics?.nodeCount || 0}
                  </Typography>
                </Box>
                <ComputerIcon color="primary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    CPU Utilization
                  </Typography>
                  <Typography variant="h5">
                    {metrics ? formatPercentage(metrics.cpuUtilization) : '0%'}
                  </Typography>
                </Box>
                <MemoryIcon color="secondary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Cost Efficiency
                  </Typography>
                  <Typography variant="h5">
                    {health ? formatPercentage(health.costEfficiency) : '0%'}
                  </Typography>
                </Box>
                <TrendingUpIcon color="primary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Recommendations Alert */}
      {recommendations.length > 0 && (
        <Alert 
          severity="info" 
          style={{ marginBottom: '24px' }}
          action={
            <Button color="inherit" size="small" onClick={() => setSelectedTab(2)}>
              View All ({recommendations.length})
            </Button>
          }
        >
          You have {recommendations.length} optimization recommendation(s) available
        </Alert>
      )}

      {/* Tabs */}
      <Paper>
        <Tabs
          value={selectedTab}
          onChange={(_: React.SyntheticEvent, newValue: number) => setSelectedTab(newValue)}
          indicatorColor="primary"
          textColor="primary"
        >
          <Tab label="Performance" />
          <Tab label="Headroom" />
          <Tab label="Recommendations" />
          <Tab label="Cost Analysis" />
        </Tabs>

        {/* Performance Tab */}
        <TabPanel value={selectedTab} index={0}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Resource Utilization" />
                <CardContent>
                  {metrics && (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={[
                        { name: 'CPU', utilization: metrics.cpuUtilization * 100, capacity: 100 },
                        { name: 'Memory', utilization: metrics.memoryUtilization * 100, capacity: 100 },
                        { name: 'Storage', utilization: metrics.storageUtilization * 100, capacity: 100 },
                      ]}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <ChartTooltip formatter={(value: number) => `${value.toFixed(1)}%`} />
                        <Bar dataKey="utilization" fill="#8884d8" />
                        <Bar dataKey="capacity" fill="#e0e0e0" opacity={0.3} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Health Indicators" />
                <CardContent>
                  {health && (
                    <List>
                      <ListItem>
                        <ListItemIcon>
                          {getHealthIcon(health.overallHealth)}
                        </ListItemIcon>
                        <ListItemText 
                          primary="Overall Health" 
                          secondary={`${health.overallHealth} (Score: ${health.healthScore.toFixed(1)})`}
                        />
                      </ListItem>
                      <ListItem>
                        <ListItemText 
                          primary="Performance Score" 
                          secondary={`${health.performanceScore.toFixed(1)}/10`}
                        />
                      </ListItem>
                      <ListItem>
                        <ListItemText 
                          primary="Reliability Score" 
                          secondary={`${health.reliabilityScore.toFixed(1)}/10`}
                        />
                      </ListItem>
                      <ListItem>
                        <ListItemText 
                          primary="Cost Efficiency" 
                          secondary={formatPercentage(health.costEfficiency)}
                        />
                      </ListItem>
                    </List>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12}>
              <Card>
                <CardHeader title="Performance Trends" />
                <CardContent>
                  {metrics?.performanceHistory && (
                    <ResponsiveContainer width="100%" height={400}>
                      <LineChart data={metrics.performanceHistory}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="timestamp" />
                        <YAxis />
                        <ChartTooltip />
                        <Legend />
                        <Line type="monotone" dataKey="cpuUtilization" stroke="#8884d8" name="CPU %" />
                        <Line type="monotone" dataKey="memoryUtilization" stroke="#82ca9d" name="Memory %" />
                        <Line type="monotone" dataKey="storageUtilization" stroke="#ffc658" name="Storage %" />
                      </LineChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Headroom Tab */}
        <TabPanel value={selectedTab} index={1}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Current Headroom" />
                <CardContent>
                  {headroom && (
                    <Box>
                      <Typography variant="h6" gutterBottom>
                        Available Capacity
                      </Typography>
                      <Box mb={2}>
                        <Typography variant="body2">CPU Headroom</Typography>
                        <LinearProgress 
                          variant="determinate" 
                          value={headroom.cpuHeadroomPercent * 100} 
                          style={{ marginBottom: '8px' }}
                        />
                        <Typography variant="caption">
                          {headroom.availableCpuCores} cores available ({formatPercentage(headroom.cpuHeadroomPercent)})
                        </Typography>
                      </Box>
                      <Box mb={2}>
                        <Typography variant="body2">Memory Headroom</Typography>
                        <LinearProgress 
                          variant="determinate" 
                          value={headroom.memoryHeadroomPercent * 100} 
                          style={{ marginBottom: '8px' }}
                        />
                        <Typography variant="caption">
                          {(headroom.availableMemoryGb).toFixed(1)} GB available ({formatPercentage(headroom.memoryHeadroomPercent)})
                        </Typography>
                      </Box>
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Workload Distribution" />
                <CardContent>
                  {headroom?.workloadDistribution && (
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={headroom.workloadDistribution}
                          dataKey="percentage"
                          nameKey="workloadType"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          fill="#8884d8"
                          label={({ name, percentage }: { name: string; percentage: number }) => `${name}: ${(percentage * 100).toFixed(1)}%`}
                        >
                          {headroom.workloadDistribution.map((_: any, index: number) => (
                            <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <ChartTooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12}>
              <Card>
                <CardHeader title="Headroom Recommendations" />
                <CardContent>
                  {headroom?.recommendations && headroom.recommendations.length > 0 ? (
                    <List>
                      {headroom.recommendations.map((rec: any, index: number) => (
                        <ListItem key={index}>
                          <ListItemIcon>
                            <TimelineIcon />
                          </ListItemIcon>
                          <ListItemText 
                            primary={rec.title}
                            secondary={`${rec.description} - Est. Impact: ${rec.impact}`}
                          />
                        </ListItem>
                      ))}
                    </List>
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      No headroom recommendations at this time.
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Recommendations Tab */}
        <TabPanel value={selectedTab} index={2}>
          <Grid container spacing={3}>
            {recommendations.map((recommendation: ClusterRecommendation, _index: number) => (
              <Grid item xs={12} key={recommendation.id}>
                <Card>
                  <CardContent>
                    <Box display="flex" justifyContent="space-between" alignItems="flex-start">
                      <Box flex={1}>
                        <Box display="flex" alignItems="center" mb={1}>
                          <Typography variant="h6" style={{ marginRight: '8px' }}>
                            {recommendation.title}
                          </Typography>
                          <Chip
                            label={recommendation.priority}
                            size="small"
                            color={recommendation.priority === 'high' ? 'secondary' : 
                                   recommendation.priority === 'medium' ? 'primary' : 'default'}
                          />
                          <Chip
                            label={recommendation.category}
                            size="small"
                            style={{ marginLeft: '8px' }}
                            variant="outlined"
                          />
                        </Box>
                        <Typography variant="body1" color="textSecondary" gutterBottom>
                          {recommendation.description}
                        </Typography>
                        <Box display="flex" gap={2} mt={1}>
                          <Typography variant="body2">
                            <strong>Estimated Savings:</strong> {formatCurrency(recommendation.estimatedMonthlySavings)}
                          </Typography>
                          <Typography variant="body2">
                            <strong>Impact:</strong> {recommendation.impact}
                          </Typography>
                        </Box>
                        {recommendation.changes.length > 0 && (
                          <Box mt={2}>
                            <Typography variant="subtitle2" gutterBottom>
                              Proposed Changes:
                            </Typography>
                            <List dense>
                              {recommendation.changes.slice(0, 3).map((change: any, changeIndex: number) => (
                                <ListItem key={changeIndex}>
                                  <ListItemText
                                    primary={`${change.field}: ${change.currentValue} → ${change.proposedValue}`}
                                    secondary={change.reason}
                                  />
                                </ListItem>
                              ))}
                              {recommendation.changes.length > 3 && (
                                <ListItem>
                                  <ListItemText secondary={`... and ${recommendation.changes.length - 3} more changes`} />
                                </ListItem>
                              )}
                            </List>
                          </Box>
                        )}
                      </Box>
                      <Box>
                        <Button
                          variant="contained"
                          color="primary"
                          onClick={() => handleApproveRecommendation(recommendation)}
                          disabled={recommendation.status !== 'pending'}
                        >
                          {recommendation.status === 'pending' ? 'Approve' : recommendation.status}
                        </Button>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            ))}

            {recommendations.length === 0 && (
              <Grid item xs={12}>
                <Box textAlign="center" py={4}>
                  <CheckIcon style={{ fontSize: 64, color: '#4caf50', marginBottom: '16px' }} />
                  <Typography variant="h6" gutterBottom>
                    No recommendations available
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Your cluster is running optimally!
                  </Typography>
                </Box>
              </Grid>
            )}
          </Grid>
        </TabPanel>

        {/* Cost Analysis Tab */}
        <TabPanel value={selectedTab} index={3}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Cost Breakdown" />
                <CardContent>
                  {metrics?.costBreakdown && (
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={Object.entries(metrics.costBreakdown).map(([key, value]: [string, number]) => ({
                            name: key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase()),
                            value,
                          }))}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          fill="#8884d8"
                          label={({ name, value }: { name: string; value: number }) => `${name}: ${formatCurrency(value)}`}
                        >
                          {Object.entries(metrics.costBreakdown).map((_: any, index: number) => (
                            <Cell key={`cell-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <ChartTooltip formatter={(value: number) => formatCurrency(value)} />
                      </PieChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Cost Trends" />
                <CardContent>
                  {health && (
                    <Box>
                      <Typography variant="h4" gutterBottom>
                        {formatCurrency(health.estimatedMonthlyCost)}
                      </Typography>
                      <Typography variant="subtitle1" color="textSecondary" gutterBottom>
                        Estimated Monthly Cost
                      </Typography>
                      <Divider style={{ margin: '16px 0' }} />
                      <Box display="flex" justifyContent="space-between" mb={1}>
                        <Typography variant="body2">Cost Efficiency</Typography>
                        <Typography variant="body2">{formatPercentage(health.costEfficiency)}</Typography>
                      </Box>
                      <Box display="flex" justifyContent="space-between" mb={1}>
                        <Typography variant="body2">Potential Monthly Savings</Typography>
                        <Typography variant="body2" style={{ color: '#4caf50' }}>
                          {formatCurrency(recommendations.reduce((sum, rec) => sum + rec.estimatedMonthlySavings, 0))}
                        </Typography>
                      </Box>
                    </Box>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12}>
              <Card>
                <CardHeader title="Cost Optimization Opportunities" />
                <CardContent>
                  {recommendations.filter(rec => rec.category === 'cost').length > 0 ? (
                    <List>
                      {recommendations
                        .filter(rec => rec.category === 'cost')
                        .map((rec: ClusterRecommendation) => (
                          <ListItem key={rec.id}>
                            <ListItemIcon>
                              <TrendingDownIcon color="primary" />
                            </ListItemIcon>
                            <ListItemText
                              primary={rec.title}
                              secondary={`${rec.description} - Save ${formatCurrency(rec.estimatedMonthlySavings)}/month`}
                            />
                          </ListItem>
                        ))}
                    </List>
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      No cost optimization opportunities identified at this time.
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>
      </Paper>

      {/* Approval Dialog */}
      <Dialog
        open={approvalDialog.open}
        onClose={() => setApprovalDialog({ open: false, recommendation: null })}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>Approve Recommendation</DialogTitle>
        <DialogContent>
          {approvalDialog.recommendation && (
            <Box>
              <Typography variant="h6" gutterBottom>
                {approvalDialog.recommendation.title}
              </Typography>
              <Typography variant="body1" gutterBottom>
                {approvalDialog.recommendation.description}
              </Typography>
              <Box mt={2}>
                <Typography variant="subtitle2" gutterBottom>
                  Estimated Impact:
                </Typography>
                <Typography variant="body2">
                  • Monthly Savings: {formatCurrency(approvalDialog.recommendation.estimatedMonthlySavings)}
                </Typography>
                <Typography variant="body2">
                  • Performance Impact: {approvalDialog.recommendation.impact}
                </Typography>
              </Box>
              {approvalDialog.recommendation.changes.length > 0 && (
                <Box mt={2}>
                  <Typography variant="subtitle2" gutterBottom>
                    Changes to be applied:
                  </Typography>
                  <List dense>
                    {approvalDialog.recommendation.changes.map((change: any, index: number) => (
                      <ListItem key={index}>
                        <ListItemText
                          primary={`${change.field}: ${change.currentValue} → ${change.proposedValue}`}
                          secondary={change.reason}
                        />
                      </ListItem>
                    ))}
                  </List>
                </Box>
              )}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setApprovalDialog({ open: false, recommendation: null })}>
            Cancel
          </Button>
          <Button onClick={confirmApproval} color="primary" variant="contained">
            Approve & Execute
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};