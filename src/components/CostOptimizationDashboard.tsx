import React, { useState, useEffect } from 'react';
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
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  Divider,
  Tab,
  Tabs,
  Paper,
} from '@material-ui/core';
import {
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  AttachMoney as MoneyIcon,
  Assessment as AssessmentIcon,
  CompareArrows as CompareIcon,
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
  ComposedChart,
  Area,
  AreaChart,
} from 'recharts';
import { ClusterMonitor } from '../monitoring/ClusterMonitor';
import { SpotOceanCostProvider } from '../providers/SpotOceanCostProvider';
import type { 
  ClusterMetrics,
  ClusterRecommendation
} from '../monitoring/ClusterMonitor';
import type {
  CostAttribution,
  TeamCostSummary,
  ServiceCostSummary
} from '../client/SpotOceanClient';

interface CostOptimizationDashboardProps {
  clusterId: string;
  clusterMonitor: ClusterMonitor;
  costProvider: SpotOceanCostProvider;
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
      id={`cost-tabpanel-${index}`}
      aria-labelledby={`cost-tab-${index}`}
      {...other}
    >
      {value === index && <Box p={3}>{children}</Box>}
    </div>
  );
}

interface CostTrend {
  date: string;
  actual: number;
  predicted: number;
  optimized: number;
  savings: number;
}

const COST_COLORS = {
  actual: '#ff6b6b',
  predicted: '#4ecdc4',
  optimized: '#45b7d1',
  savings: '#96ceb4',
};

const PIE_COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#00ff88'];

export const CostOptimizationDashboard: React.FC<CostOptimizationDashboardProps> = ({
  clusterId,
  clusterMonitor,
  costProvider,
  refreshInterval = 30000,
}) => {
  const [metrics, setMetrics] = useState<ClusterMetrics | null>(null);
  const [recommendations, setRecommendations] = useState<ClusterRecommendation[]>([]);
  const [costAttribution, setCostAttribution] = useState<CostAttribution[]>([]);
  const [teamCosts, setTeamCosts] = useState<TeamCostSummary[]>([]);
  const [serviceCosts, setServiceCosts] = useState<ServiceCostSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedTab, setSelectedTab] = useState(0);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [
        metricsData,
        recommendationsData,
        costData,
        teamData,
        serviceData,
      ] = await Promise.all([
        clusterMonitor.collectClusterMetrics(clusterId),
        clusterMonitor.generateRecommendations(clusterId),
        costProvider.getCostAttribution({ clusterId }),
        costProvider.getTeamCostSummary({ timeRange: 30 }),
        costProvider.getServiceCostSummary({ timeRange: 30 }),
      ]);

      setMetrics(metricsData);
      setRecommendations(recommendationsData);
      setCostAttribution(costData);
      setTeamCosts(teamData);
      setServiceCosts(serviceData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load cost data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, refreshInterval);
    return () => clearInterval(interval);
  }, [clusterId, refreshInterval]);

  const formatCurrency = (amount: number) => `$${amount.toFixed(2)}`;
  const formatPercentage = (value: number) => `${(value * 100).toFixed(1)}%`;

  const generateCostTrends = (): CostTrend[] => {
    if (!metrics?.costHistory) return [];
    
    return metrics.costHistory.map((entry, index) => {
      const actualCost = entry.totalCost;
      const savingsFromRecommendations = recommendations.reduce((sum, rec) => 
        sum + rec.estimatedMonthlySavings, 0) / 30; // Daily savings
      const optimizedCost = actualCost - savingsFromRecommendations;
      
      return {
        date: new Date(entry.timestamp).toLocaleDateString(),
        actual: actualCost,
        predicted: actualCost * 1.05, // Simple prediction
        optimized: Math.max(optimizedCost, actualCost * 0.7), // At least 30% of original
        savings: savingsFromRecommendations,
      };
    });
  };

  const calculateTotalSavings = () => {
    return recommendations
      .filter(rec => rec.category === 'cost')
      .reduce((sum, rec) => sum + rec.estimatedMonthlySavings, 0);
  };

  const getCostBreakdownData = () => {
    if (!metrics?.costBreakdown) return [];
    
    return Object.entries(metrics.costBreakdown).map(([key, value]) => ({
      name: key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase()),
      value,
    }));
  };

  const getTopCostDrivers = () => {
    const combined = [
      ...teamCosts.map(team => ({ type: 'Team', name: team.team, cost: team.totalCost })),
      ...serviceCosts.map(service => ({ type: 'Service', name: service.service, cost: service.totalCost })),
    ];
    
    return combined
      .sort((a, b) => b.cost - a.cost)
      .slice(0, 10);
  };

  if (loading && !metrics) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={400}>
        <LinearProgress style={{ width: '50%' }} />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error">
        {error}
        <Button onClick={loadData} style={{ marginLeft: '8px' }}>
          Retry
        </Button>
      </Alert>
    );
  }

  const costTrends = generateCostTrends();
  const totalSavings = calculateTotalSavings();
  const costBreakdown = getCostBreakdownData();
  const topCostDrivers = getTopCostDrivers();
  const currentMonthlyCost = metrics?.costBreakdown ? 
    Object.values(metrics.costBreakdown).reduce((sum, cost) => sum + cost, 0) * 30 : 0;

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Cost Optimization Dashboard
      </Typography>

      {/* Summary Cards */}
      <Grid container spacing={3} style={{ marginBottom: '24px' }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Monthly Cost
                  </Typography>
                  <Typography variant="h5">
                    {formatCurrency(currentMonthlyCost)}
                  </Typography>
                </Box>
                <MoneyIcon color="primary" />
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
                    Potential Savings
                  </Typography>
                  <Typography variant="h5" style={{ color: '#4caf50' }}>
                    {formatCurrency(totalSavings)}
                  </Typography>
                </Box>
                <TrendingDownIcon style={{ color: '#4caf50' }} />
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
                    Savings Percentage
                  </Typography>
                  <Typography variant="h5" style={{ color: '#4caf50' }}>
                    {currentMonthlyCost > 0 ? formatPercentage(totalSavings / currentMonthlyCost) : '0%'}
                  </Typography>
                </Box>
                <AssessmentIcon style={{ color: '#4caf50' }} />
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
                    Opportunities
                  </Typography>
                  <Typography variant="h5">
                    {recommendations.filter(r => r.category === 'cost').length}
                  </Typography>
                </Box>
                <CompareIcon color="secondary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Savings Alert */}
      {totalSavings > 0 && (
        <Alert severity="success" style={{ marginBottom: '24px' }}>
          You could save {formatCurrency(totalSavings)} per month ({formatPercentage(totalSavings / currentMonthlyCost)}) 
          by implementing the available cost optimization recommendations.
        </Alert>
      )}

      {/* Tabs */}
      <Paper>
        <Tabs
          value={selectedTab}
          onChange={(_, newValue) => setSelectedTab(newValue)}
          indicatorColor="primary"
          textColor="primary"
        >
          <Tab label="Cost Trends" />
          <Tab label="Breakdown" />
          <Tab label="Attribution" />
          <Tab label="Recommendations" />
        </Tabs>

        {/* Cost Trends Tab */}
        <TabPanel value={selectedTab} index={0}>
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <Card>
                <CardHeader title="Cost Trends & Projections" />
                <CardContent>
                  {costTrends.length > 0 ? (
                    <ResponsiveContainer width="100%" height={400}>
                      <ComposedChart data={costTrends}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="date" />
                        <YAxis />
                        <ChartTooltip formatter={(value) => formatCurrency(value as number)} />
                        <Legend />
                        <Area
                          type="monotone"
                          dataKey="savings"
                          fill={COST_COLORS.savings}
                          stroke={COST_COLORS.savings}
                          name="Potential Savings"
                          fillOpacity={0.3}
                        />
                        <Line
                          type="monotone"
                          dataKey="actual"
                          stroke={COST_COLORS.actual}
                          strokeWidth={2}
                          name="Actual Cost"
                        />
                        <Line
                          type="monotone"
                          dataKey="optimized"
                          stroke={COST_COLORS.optimized}
                          strokeWidth={2}
                          strokeDasharray="5 5"
                          name="Optimized Cost"
                        />
                        <Line
                          type="monotone"
                          dataKey="predicted"
                          stroke={COST_COLORS.predicted}
                          strokeWidth={1}
                          strokeDasharray="2 2"
                          name="Predicted Cost"
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  ) : (
                    <Typography variant="body1" color="textSecondary">
                      No cost trend data available yet. Data will appear as metrics are collected over time.
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Breakdown Tab */}
        <TabPanel value={selectedTab} index={1}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Cost Breakdown by Resource" />
                <CardContent>
                  {costBreakdown.length > 0 ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <PieChart>
                        <Pie
                          data={costBreakdown}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={80}
                          fill="#8884d8"
                          label={({ name, value }) => `${name}: ${formatCurrency(value)}`}
                        >
                          {costBreakdown.map((_, index) => (
                            <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <ChartTooltip formatter={(value) => formatCurrency(value as number)} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      No cost breakdown data available.
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Top Cost Drivers" />
                <CardContent>
                  {topCostDrivers.length > 0 ? (
                    <List>
                      {topCostDrivers.map((driver, index) => (
                        <ListItem key={`${driver.type}-${driver.name}`}>
                          <ListItemIcon>
                            <Box
                              width={16}
                              height={16}
                              bgcolor={PIE_COLORS[index % PIE_COLORS.length]}
                              borderRadius="50%"
                            />
                          </ListItemIcon>
                          <ListItemText
                            primary={`${driver.name} (${driver.type})`}
                            secondary={formatCurrency(driver.cost)}
                          />
                        </ListItem>
                      ))}
                    </List>
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      No cost driver data available.
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12}>
              <Card>
                <CardHeader title="Cost Efficiency Metrics" />
                <CardContent>
                  <Grid container spacing={3}>
                    <Grid item xs={12} md={4}>
                      <Box textAlign="center">
                        <Typography variant="h4" color="primary">
                          {metrics?.cpuUtilization ? formatPercentage(metrics.cpuUtilization) : '0%'}
                        </Typography>
                        <Typography variant="subtitle1">CPU Efficiency</Typography>
                        <Typography variant="body2" color="textSecondary">
                          Higher utilization = better cost efficiency
                        </Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <Box textAlign="center">
                        <Typography variant="h4" color="secondary">
                          {metrics?.memoryUtilization ? formatPercentage(metrics.memoryUtilization) : '0%'}
                        </Typography>
                        <Typography variant="subtitle1">Memory Efficiency</Typography>
                        <Typography variant="body2" color="textSecondary">
                          Optimal range: 60-80%
                        </Typography>
                      </Box>
                    </Grid>
                    <Grid item xs={12} md={4}>
                      <Box textAlign="center">
                        <Typography variant="h4" style={{ color: '#4caf50' }}>
                          {totalSavings > 0 ? formatPercentage(totalSavings / currentMonthlyCost) : '0%'}
                        </Typography>
                        <Typography variant="subtitle1">Optimization Potential</Typography>
                        <Typography variant="body2" color="textSecondary">
                          Available cost savings
                        </Typography>
                      </Box>
                    </Grid>
                  </Grid>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Attribution Tab */}
        <TabPanel value={selectedTab} index={2}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Cost by Team" />
                <CardContent>
                  {teamCosts.length > 0 ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={teamCosts}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="team" />
                        <YAxis />
                        <ChartTooltip formatter={(value) => formatCurrency(value as number)} />
                        <Bar dataKey="totalCost" fill="#8884d8" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      No team cost data available.
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={6}>
              <Card>
                <CardHeader title="Cost by Service" />
                <CardContent>
                  {serviceCosts.length > 0 ? (
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={serviceCosts}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="service" />
                        <YAxis />
                        <ChartTooltip formatter={(value) => formatCurrency(value as number)} />
                        <Bar dataKey="totalCost" fill="#82ca9d" />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      No service cost data available.
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12}>
              <Card>
                <CardHeader title="Detailed Cost Attribution" />
                <CardContent>
                  {costAttribution.length > 0 ? (
                    <List>
                      {costAttribution.slice(0, 10).map((cost, index) => (
                        <React.Fragment key={cost.resourceId}>
                          <ListItem>
                            <ListItemText
                              primary={`${cost.resourceName} (${cost.resourceType})`}
                              secondary={
                                <Box>
                                  <Typography variant="body2">
                                    Team: {cost.team || 'Unknown'} | Service: {cost.service || 'Unknown'}
                                  </Typography>
                                  <Typography variant="body2">
                                    Daily Cost: {formatCurrency(cost.dailyCost)} | 
                                    Monthly: {formatCurrency(cost.monthlyCost)}
                                  </Typography>
                                </Box>
                              }
                            />
                            <Typography variant="h6">
                              {formatCurrency(cost.dailyCost)}
                            </Typography>
                          </ListItem>
                          {index < Math.min(costAttribution.length - 1, 9) && <Divider />}
                        </React.Fragment>
                      ))}
                    </List>
                  ) : (
                    <Typography variant="body2" color="textSecondary">
                      No cost attribution data available.
                    </Typography>
                  )}
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </TabPanel>

        {/* Recommendations Tab */}
        <TabPanel value={selectedTab} index={3}>
          <Grid container spacing={3}>
            {recommendations.filter(rec => rec.category === 'cost').map((recommendation) => (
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
                        </Box>
                        <Typography variant="body1" color="textSecondary" gutterBottom>
                          {recommendation.description}
                        </Typography>
                        <Box display="flex" gap={2} mt={1}>
                          <Typography variant="body2">
                            <strong>Monthly Savings:</strong> {formatCurrency(recommendation.estimatedMonthlySavings)}
                          </Typography>
                          <Typography variant="body2">
                            <strong>Impact:</strong> {recommendation.impact}
                          </Typography>
                        </Box>
                      </Box>
                      <Box textAlign="right">
                        <Typography variant="h6" style={{ color: '#4caf50' }}>
                          {formatCurrency(recommendation.estimatedMonthlySavings)}
                        </Typography>
                        <Typography variant="caption" color="textSecondary">
                          per month
                        </Typography>
                      </Box>
                    </Box>
                  </CardContent>
                </Card>
              </Grid>
            ))}

            {recommendations.filter(rec => rec.category === 'cost').length === 0 && (
              <Grid item xs={12}>
                <Box textAlign="center" py={4}>
                  <TrendingUpIcon style={{ fontSize: 64, color: '#4caf50', marginBottom: '16px' }} />
                  <Typography variant="h6" gutterBottom>
                    No cost optimization opportunities
                  </Typography>
                  <Typography variant="body2" color="textSecondary">
                    Your cluster is already running at optimal cost efficiency!
                  </Typography>
                </Box>
              </Grid>
            )}
          </Grid>
        </TabPanel>
      </Paper>
    </Box>
  );
};