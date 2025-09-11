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
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Tooltip,
} from '@material-ui/core';
import {
  ExpandMore as ExpandMoreIcon,
  TrendingUp as TrendingUpIcon,
  Warning as WarningIcon,
  Info as InfoIcon,
  Computer as ComputerIcon,
  Memory as MemoryIcon,
  Storage as StorageIcon,
} from '@material-ui/icons';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ChartTooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { ClusterMonitor } from '../monitoring/ClusterMonitor';
import type { HeadroomMetrics, ClusterMetrics } from '../monitoring/ClusterMonitor';

interface HeadroomVisualizationProps {
  clusterId: string;
  clusterMonitor: ClusterMonitor;
  refreshInterval?: number;
  showPredictions?: boolean;
}

const RESOURCE_COLORS = {
  cpu: '#ff6b6b',
  memory: '#4ecdc4',
  storage: '#ffe66d',
  network: '#95e1d3',
};

const WORKLOAD_COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff7300', '#00ff88'];

export const HeadroomVisualization: React.FC<HeadroomVisualizationProps> = ({
  clusterId,
  clusterMonitor,
  refreshInterval = 60000,
  showPredictions = true,
}) => {
  const [headroom, setHeadroom] = useState<HeadroomMetrics | null>(null);
  const [metrics, setMetrics] = useState<ClusterMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedPanel, setExpandedPanel] = useState<string | false>('overview');

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [headroomData, metricsData] = await Promise.all([
        clusterMonitor.getHeadroomMetrics(clusterId),
        clusterMonitor.collectClusterMetrics(clusterId),
      ]);

      setHeadroom(headroomData);
      setMetrics(metricsData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load headroom data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, refreshInterval);
    return () => clearInterval(interval);
  }, [clusterId, refreshInterval]);

  const handlePanelChange = (panel: string) => (event: React.ChangeEvent<{}>, isExpanded: boolean) => {
    setExpandedPanel(isExpanded ? panel : false);
  };

  const formatPercentage = (value: number) => `${(value * 100).toFixed(1)}%`;
  const formatCores = (cores: number) => `${cores.toFixed(1)} cores`;
  const formatMemory = (gb: number) => `${gb.toFixed(1)} GB`;

  const getHeadroomStatus = (percentage: number) => {
    if (percentage >= 0.3) return { level: 'healthy', color: '#4caf50', icon: <TrendingUpIcon /> };
    if (percentage >= 0.15) return { level: 'warning', color: '#ff9800', icon: <WarningIcon /> };
    return { level: 'critical', color: '#f44336', icon: <WarningIcon /> };
  };

  const generateCapacityData = () => {
    if (!headroom || !metrics) return [];
    
    return [
      {
        resource: 'CPU',
        used: metrics.cpuUtilization * 100,
        available: headroom.cpuHeadroomPercent * 100,
        total: 100,
        usedValue: `${(metrics.cpuUtilization * metrics.totalCpuCores).toFixed(1)} cores`,
        availableValue: formatCores(headroom.availableCpuCores),
        totalValue: formatCores(metrics.totalCpuCores),
      },
      {
        resource: 'Memory',
        used: metrics.memoryUtilization * 100,
        available: headroom.memoryHeadroomPercent * 100,
        total: 100,
        usedValue: `${(metrics.memoryUtilization * metrics.totalMemoryGb).toFixed(1)} GB`,
        availableValue: formatMemory(headroom.availableMemoryGb),
        totalValue: formatMemory(metrics.totalMemoryGb),
      },
      {
        resource: 'Storage',
        used: metrics.storageUtilization * 100,
        available: (1 - metrics.storageUtilization) * 100,
        total: 100,
        usedValue: `${(metrics.storageUtilization * metrics.totalStorageGb).toFixed(1)} GB`,
        availableValue: `${((1 - metrics.storageUtilization) * metrics.totalStorageGb).toFixed(1)} GB`,
        totalValue: formatMemory(metrics.totalStorageGb),
      },
    ];
  };

  if (loading && !headroom) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={300}>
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

  const capacityData = generateCapacityData();
  const cpuStatus = getHeadroomStatus(headroom?.cpuHeadroomPercent || 0);
  const memoryStatus = getHeadroomStatus(headroom?.memoryHeadroomPercent || 0);

  return (
    <Box>
      <Typography variant="h5" gutterBottom>
        Headroom Analysis
      </Typography>

      {/* Overview Cards */}
      <Grid container spacing={2} style={{ marginBottom: '16px' }}>
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    CPU Headroom
                  </Typography>
                  <Typography variant="h6" style={{ color: cpuStatus.color }}>
                    {headroom ? formatPercentage(headroom.cpuHeadroomPercent) : '0%'}
                  </Typography>
                  <Typography variant="body2">
                    {headroom ? formatCores(headroom.availableCpuCores) : '0 cores'} available
                  </Typography>
                </Box>
                <ComputerIcon style={{ color: cpuStatus.color }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Memory Headroom
                  </Typography>
                  <Typography variant="h6" style={{ color: memoryStatus.color }}>
                    {headroom ? formatPercentage(headroom.memoryHeadroomPercent) : '0%'}
                  </Typography>
                  <Typography variant="body2">
                    {headroom ? formatMemory(headroom.availableMemoryGb) : '0 GB'} available
                  </Typography>
                </Box>
                <MemoryIcon style={{ color: memoryStatus.color }} />
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Box>
                  <Typography color="textSecondary" gutterBottom>
                    Buffer Recommendation
                  </Typography>
                  <Typography variant="h6">
                    {headroom?.recommendedBufferPercent ? 
                      formatPercentage(headroom.recommendedBufferPercent) : 'N/A'}
                  </Typography>
                  <Typography variant="body2">
                    Suggested buffer
                  </Typography>
                </Box>
                <TrendingUpIcon color="primary" />
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Detailed Analysis Accordions */}
      <Accordion expanded={expandedPanel === 'overview'} onChange={handlePanelChange('overview')}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="h6">Capacity Overview</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={3}>
            <Grid item xs={12} md={8}>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={capacityData} layout="horizontal">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" domain={[0, 100]} />
                  <YAxis dataKey="resource" type="category" />
                  <ChartTooltip 
                    formatter={(value, name) => {
                      const item = capacityData.find(d => d.resource === name);
                      if (name === 'used') return [item?.usedValue, 'Used'];
                      if (name === 'available') return [item?.availableValue, 'Available'];
                      return [value, name];
                    }}
                  />
                  <Legend />
                  <Bar dataKey="used" stackId="a" fill="#ff7300" name="Used" />
                  <Bar dataKey="available" stackId="a" fill="#00ff88" name="Available" />
                </BarChart>
              </ResponsiveContainer>
            </Grid>
            <Grid item xs={12} md={4}>
              <List>
                {capacityData.map((item) => (
                  <ListItem key={item.resource}>
                    <ListItemText
                      primary={item.resource}
                      secondary={
                        <Box>
                          <Typography variant="body2">
                            Used: {item.usedValue} ({item.used.toFixed(1)}%)
                          </Typography>
                          <Typography variant="body2">
                            Available: {item.availableValue} ({item.available.toFixed(1)}%)
                          </Typography>
                          <Typography variant="body2">
                            Total: {item.totalValue}
                          </Typography>
                        </Box>
                      }
                    />
                  </ListItem>
                ))}
              </List>
            </Grid>
          </Grid>
        </AccordionDetails>
      </Accordion>

      <Accordion expanded={expandedPanel === 'workloads'} onChange={handlePanelChange('workloads')}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="h6">Workload Distribution</Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Grid container spacing={3}>
            {headroom?.workloadDistribution && headroom.workloadDistribution.length > 0 ? (
              <>
                <Grid item xs={12} md={6}>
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
                        label={({ workloadType, percentage }) => 
                          `${workloadType}: ${(percentage * 100).toFixed(1)}%`}
                      >
                        {headroom.workloadDistribution.map((_, index) => (
                          <Cell 
                            key={`cell-${index}`} 
                            fill={WORKLOAD_COLORS[index % WORKLOAD_COLORS.length]} 
                          />
                        ))}
                      </Pie>
                      <ChartTooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </Grid>
                <Grid item xs={12} md={6}>
                  <List>
                    {headroom.workloadDistribution.map((workload, index) => (
                      <ListItem key={workload.workloadType}>
                        <ListItemIcon>
                          <Box
                            width={16}
                            height={16}
                            bgcolor={WORKLOAD_COLORS[index % WORKLOAD_COLORS.length]}
                            borderRadius="50%"
                          />
                        </ListItemIcon>
                        <ListItemText
                          primary={workload.workloadType}
                          secondary={
                            <Box>
                              <Typography variant="body2">
                                {formatPercentage(workload.percentage)} of cluster capacity
                              </Typography>
                              <Typography variant="body2">
                                CPU: {formatCores(workload.cpuCores)} | 
                                Memory: {formatMemory(workload.memoryGb)}
                              </Typography>
                            </Box>
                          }
                        />
                      </ListItem>
                    ))}
                  </List>
                </Grid>
              </>
            ) : (
              <Grid item xs={12}>
                <Typography variant="body1" color="textSecondary">
                  No workload distribution data available.
                </Typography>
              </Grid>
            )}
          </Grid>
        </AccordionDetails>
      </Accordion>

      {showPredictions && headroom?.predictions && (
        <Accordion expanded={expandedPanel === 'predictions'} onChange={handlePanelChange('predictions')}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <Typography variant="h6">Capacity Predictions</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Grid container spacing={3}>
              <Grid item xs={12}>
                <ResponsiveContainer width="100%" height={400}>
                  <LineChart data={headroom.predictions}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="timestamp" />
                    <YAxis />
                    <ChartTooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="predictedCpuUtilization"
                      stroke={RESOURCE_COLORS.cpu}
                      strokeDasharray="5 5"
                      name="Predicted CPU %"
                    />
                    <Line
                      type="monotone"
                      dataKey="predictedMemoryUtilization"
                      stroke={RESOURCE_COLORS.memory}
                      strokeDasharray="5 5"
                      name="Predicted Memory %"
                    />
                    <Line
                      type="monotone"
                      dataKey="currentCpuUtilization"
                      stroke={RESOURCE_COLORS.cpu}
                      name="Current CPU %"
                    />
                    <Line
                      type="monotone"
                      dataKey="currentMemoryUtilization"
                      stroke={RESOURCE_COLORS.memory}
                      name="Current Memory %"
                    />
                  </LineChart>
                </ResponsiveContainer>
              </Grid>
              <Grid item xs={12}>
                <Alert severity="info" icon={<InfoIcon />}>
                  <Typography variant="body2">
                    Predictions are based on current usage trends and scheduled workloads. 
                    Consider scaling resources if predicted utilization exceeds 80%.
                  </Typography>
                </Alert>
              </Grid>
            </Grid>
          </AccordionDetails>
        </Accordion>
      )}

      <Accordion expanded={expandedPanel === 'recommendations'} onChange={handlePanelChange('recommendations')}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
          <Typography variant="h6">Headroom Recommendations</Typography>
        </AccordionSummary>
        <AccordionDetails>
          {headroom?.recommendations && headroom.recommendations.length > 0 ? (
            <List>
              {headroom.recommendations.map((rec, index) => (
                <ListItem key={index}>
                  <ListItemIcon>
                    <InfoIcon color="primary" />
                  </ListItemIcon>
                  <ListItemText
                    primary={rec.title}
                    secondary={
                      <Box>
                        <Typography variant="body2" gutterBottom>
                          {rec.description}
                        </Typography>
                        <Chip
                          size="small"
                          label={`Impact: ${rec.impact}`}
                          color={rec.impact === 'high' ? 'secondary' : 
                                 rec.impact === 'medium' ? 'primary' : 'default'}
                        />
                        {rec.estimatedTimeframe && (
                          <Chip
                            size="small"
                            label={`Timeframe: ${rec.estimatedTimeframe}`}
                            style={{ marginLeft: '8px' }}
                            variant="outlined"
                          />
                        )}
                      </Box>
                    }
                  />
                </ListItem>
              ))}
            </List>
          ) : (
            <Box textAlign="center" py={4}>
              <TrendingUpIcon style={{ fontSize: 48, color: '#4caf50', marginBottom: '16px' }} />
              <Typography variant="h6" gutterBottom>
                Optimal Headroom
              </Typography>
              <Typography variant="body2" color="textSecondary">
                Your cluster has sufficient headroom for current and predicted workloads.
              </Typography>
            </Box>
          )}
        </AccordionDetails>
      </Accordion>
    </Box>
  );
};