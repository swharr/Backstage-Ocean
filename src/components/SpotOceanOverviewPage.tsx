import React, { useState, useEffect, FC } from 'react';
import {
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  Button,
  Tab,
  Tabs,
  Paper,
  Alert,
  CircularProgress,
  Breadcrumbs,
  Link,
  Chip,
} from '@material-ui/core';
import {
  Dashboard as DashboardIcon,
  TrendingUp as TrendingUpIcon,
  Assessment as AssessmentIcon,
  Settings as SettingsIcon,
  Timeline as TimelineIcon,
  AttachMoney as MoneyIcon,
} from '@material-ui/icons';
import { useEntity } from '@backstage/plugin-catalog-react';
import { ClusterStatusDashboard } from './ClusterStatusDashboard';
import { HeadroomVisualization } from './HeadroomVisualization';
import { CostOptimizationDashboard } from './CostOptimizationDashboard';
import { OptimizationDashboard } from './OptimizationDashboard';
import { CostSummaryCard } from './CostSummaryCard';
import { CostAttributionTable } from './CostAttributionTable';
import { ClusterMonitor } from '../monitoring/ClusterMonitor';
import { RecommendationManager } from '../monitoring/RecommendationManager';
import { SpotOceanClient } from '../client/SpotOceanClient';
import { SpotOceanCostProvider } from '../providers/SpotOceanCostProvider';
import { OptimizationClient } from '../optimization/OptimizationClient';
import * as winston from 'winston';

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
      id={`overview-tabpanel-${index}`}
      aria-labelledby={`overview-tab-${index}`}
      {...other}
    >
      {value === index && <Box>{children}</Box>}
    </div>
  );
}

interface QuickStats {
  totalClusters: number;
  totalMonthlyCost: number;
  potentialSavings: number;
  healthyResources: number;
  pendingRecommendations: number;
}

export const SpotOceanOverviewPage: React.FC = () => {
  const { entity } = useEntity();
  const [selectedTab, setSelectedTab] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quickStats, setQuickStats] = useState<QuickStats>({
    totalClusters: 0,
    totalMonthlyCost: 0,
    potentialSavings: 0,
    healthyResources: 0,
    pendingRecommendations: 0,
  });

  // Initialize clients (in real app, these would come from context/props)
  const logger = winston.createLogger({ level: 'info', transports: [new winston.transports.Console()] });
  
  // TODO: In real implementation, these credentials should come from:
  // 1. Backstage configuration service
  // 2. Props passed from parent components 
  // 3. React context with proper security handling
  // NEVER use process.env directly in frontend components
  const spotClient = new SpotOceanClient({
    token: 'REPLACE_WITH_PROPER_CONFIG_TOKEN',
    accountId: 'REPLACE_WITH_PROPER_CONFIG_ACCOUNT_ID',
    logger,
  });
  
  const clusterMonitor = new ClusterMonitor(spotClient, logger);
  const recommendationManager = new RecommendationManager(spotClient, clusterMonitor, logger);
  // Create a mock config for the cost provider
  const mockConfig = {
    getString: (key: string) => {
      switch (key) {
        case 'id': return 'overview-provider';
        case 'baseUrl': return 'https://api.spotinst.com';
        case 'accountId': return 'act-12345';
        case 'token': return 'token-123';
        default: throw new Error(`Unknown config key: ${key}`);
      }
    },
    getOptionalNumber: (key: string) => key === 'costPeriodDays' ? 30 : undefined,
  } as any;

  const costProvider = SpotOceanCostProvider.fromConfig(mockConfig, {
    discovery: {} as any,
    logger,
  });
  const optimizationClient = new OptimizationClient({
    spotOceanClient: spotClient,
    logger,
    enableOptimization: true,
    enableInterception: true,
  });

  // Get cluster ID from entity annotations
  const clusterId = entity.metadata.annotations?.['spot.io/ocean-cluster-id'] || 'default-cluster';
  const environment = entity.metadata.annotations?.['environment'] || 'production';

  const loadQuickStats = async () => {
    try {
      setLoading(true);
      setError(null);

      // Load summary data from various sources
      const [clusters, costSummary, optimizationSummary] = await Promise.all([
        spotClient.getOceanClusters(),
        costProvider.getTeamCostSummary({ timeRange: 30 }),
        optimizationClient.getOptimizationSummary(),
      ]);

      const totalMonthlyCost = costSummary.reduce((sum: number, team: any) => sum + team.totalCost, 0);
      
      setQuickStats({
        totalClusters: clusters.length,
        totalMonthlyCost,
        potentialSavings: optimizationSummary.totalMonthlySavingsUsd,
        healthyResources: optimizationSummary.totalResourcesOptimized,
        pendingRecommendations: 0, // Would be calculated from pending recommendations
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load overview data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuickStats();
    const interval = setInterval(loadQuickStats, 60000); // Refresh every minute
    return () => clearInterval(interval);
  }, []);

  const formatCurrency = (amount: number) => `$${amount.toFixed(2)}`;
  const formatNumber = (num: number) => num.toLocaleString();

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={400}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box p={3}>
      {/* Header */}
      <Box mb={3}>
        <Breadcrumbs aria-label="breadcrumb">
          <Link color="inherit" href="/catalog">
            Catalog
          </Link>
          <Link color="inherit" href={`/catalog/${entity.kind}/${entity.metadata.name}`}>
            {entity.metadata.name}
          </Link>
          <Typography color="textPrimary">Spot Ocean</Typography>
        </Breadcrumbs>
        
        <Box display="flex" alignItems="center" justifyContent="space-between" mt={2}>
          <Box>
            <Typography variant="h4" gutterBottom>
              Spot Ocean Management
            </Typography>
            <Typography variant="body1" color="textSecondary">
              Cluster: {entity.metadata.name} • Environment: {environment}
            </Typography>
          </Box>
          <Box>
            <Chip label={`Cluster ID: ${clusterId}`} variant="outlined" />
          </Box>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" style={{ marginBottom: '16px' }}>
          {error}
        </Alert>
      )}

      {/* Quick Stats Cards */}
      <Grid container spacing={3} style={{ marginBottom: '24px' }}>
        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Clusters
                  </Typography>
                  <Typography variant="h5">
                    {formatNumber(quickStats.totalClusters)}
                  </Typography>
                </Box>
                <DashboardIcon color="primary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Monthly Cost
                  </Typography>
                  <Typography variant="h5">
                    {formatCurrency(quickStats.totalMonthlyCost)}
                  </Typography>
                </Box>
                <MoneyIcon color="primary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Potential Savings
                  </Typography>
                  <Typography variant="h5" style={{ color: '#4caf50' }}>
                    {formatCurrency(quickStats.potentialSavings)}
                  </Typography>
                </Box>
                <TrendingUpIcon style={{ color: '#4caf50' }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Healthy Resources
                  </Typography>
                  <Typography variant="h5">
                    {formatNumber(quickStats.healthyResources)}
                  </Typography>
                </Box>
                <AssessmentIcon color="secondary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={2.4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Recommendations
                  </Typography>
                  <Typography variant="h5">
                    {formatNumber(quickStats.pendingRecommendations)}
                  </Typography>
                </Box>
                <TimelineIcon color="info" />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Main Content Tabs */}
      <Paper>
        <Tabs
          value={selectedTab}
          onChange={(_: React.SyntheticEvent, newValue: number) => setSelectedTab(newValue)}
          indicatorColor="primary"
          textColor="primary"
          variant="scrollable"
          scrollButtons="auto"
        >
          <Tab label="Cluster Status" icon={<DashboardIcon />} />
          <Tab label="Performance" icon={<TimelineIcon />} />
          <Tab label="Cost Analysis" icon={<MoneyIcon />} />
          <Tab label="Optimization" icon={<SettingsIcon />} />
          <Tab label="Cost Attribution" icon={<AssessmentIcon />} />
        </Tabs>

        {/* Cluster Status Tab */}
        <TabPanel value={selectedTab} index={0}>
          <ClusterStatusDashboard
            clusterId={clusterId}
            clusterMonitor={clusterMonitor}
            recommendationManager={recommendationManager}
          />
        </TabPanel>

        {/* Performance Tab */}
        <TabPanel value={selectedTab} index={1}>
          <Grid container spacing={3}>
            <Grid item xs={12}>
              <HeadroomVisualization
                clusterId={clusterId}
                clusterMonitor={clusterMonitor}
                showPredictions={true}
              />
            </Grid>
          </Grid>
        </TabPanel>

        {/* Cost Analysis Tab */}
        <TabPanel value={selectedTab} index={2}>
          <CostOptimizationDashboard
            clusterId={clusterId}
            clusterMonitor={clusterMonitor}
            costProvider={costProvider}
          />
        </TabPanel>

        {/* Optimization Tab */}
        <TabPanel value={selectedTab} index={3}>
          <OptimizationDashboard
            optimizationClient={optimizationClient}
            environment={environment}
          />
        </TabPanel>

        {/* Cost Attribution Tab */}
        <TabPanel value={selectedTab} index={4}>
          <Grid container spacing={3}>
            <Grid item xs={12} md={4}>
              <CostSummaryCard costProvider={costProvider} />
            </Grid>
            <Grid item xs={12} md={8}>
              <CostAttributionTable costProvider={costProvider} />
            </Grid>
          </Grid>
        </TabPanel>
      </Paper>

      {/* Footer Actions */}
      <Box mt={3} display="flex" justifyContent="space-between" alignItems="center">
        <Typography variant="body2" color="textSecondary">
          Last updated: {new Date().toLocaleString()}
        </Typography>
        <Box>
          <Button
            variant="outlined"
            startIcon={<SettingsIcon />}
            style={{ marginRight: '8px' }}
          >
            Configuration
          </Button>
          <Button
            variant="contained"
            color="primary"
            startIcon={<TrendingUpIcon />}
          >
            View Reports
          </Button>
        </Box>
      </Box>
    </Box>
  );
};