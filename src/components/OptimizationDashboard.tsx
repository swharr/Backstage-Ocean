import React, { useState, useEffect } from 'react';
import {
  Card,
  CardContent,
  Typography,
  Box,
  Grid,
  LinearProgress,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Button,
  Switch,
  FormControlLabel,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
} from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LineChart,
  Line,
} from 'recharts';
import { OptimizationSummary, OptimizationResult } from '../optimization/OptimizationClient';

const useStyles = makeStyles(theme => ({
  root: {
    padding: theme.spacing(3),
  },
  card: {
    height: '100%',
  },
  metric: {
    textAlign: 'center',
    padding: theme.spacing(2),
  },
  metricValue: {
    fontSize: '2rem',
    fontWeight: 'bold',
    color: theme.palette.primary.main,
  },
  metricLabel: {
    color: theme.palette.text.secondary,
    marginTop: theme.spacing(1),
  },
  savingsValue: {
    fontSize: '2rem',
    fontWeight: 'bold',
    color: theme.palette.success.main,
  },
  chartContainer: {
    height: 300,
    marginTop: theme.spacing(2),
  },
  controls: {
    marginBottom: theme.spacing(3),
    display: 'flex',
    gap: theme.spacing(2),
    alignItems: 'center',
  },
  environmentChip: {
    margin: theme.spacing(0.5),
  },
  optimizationRow: {
    '&:hover': {
      backgroundColor: theme.palette.action.hover,
    },
  },
}));

interface OptimizationDashboardProps {
  summary: OptimizationSummary;
  onRefresh?: () => void;
  onToggleOptimization?: (enabled: boolean) => void;
  onEnvironmentFilter?: (environment: string) => void;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];

export const OptimizationDashboard: React.FC<OptimizationDashboardProps> = ({
  summary,
  onRefresh,
  onToggleOptimization,
  onEnvironmentFilter,
}) => {
  const classes = useStyles();
  const [optimizationEnabled, setOptimizationEnabled] = useState(true);
  const [selectedEnvironment, setSelectedEnvironment] = useState('all');
  const [timeRange, setTimeRange] = useState('30d');

  const handleOptimizationToggle = (event: React.ChangeEvent<HTMLInputElement>) => {
    const enabled = event.target.checked;
    setOptimizationEnabled(enabled);
    onToggleOptimization?.(enabled);
  };

  const handleEnvironmentChange = (event: any) => {
    const environment = event.target.value;
    setSelectedEnvironment(environment);
    onEnvironmentFilter?.(environment);
  };

  // Prepare chart data
  const environmentChartData = Object.entries(summary.optimizationsByEnvironment).map(([env, data]) => ({
    name: env,
    optimizations: data.count,
    savings: data.savingsUsd,
    savingsPercent: data.savingsPercent,
  }));

  const resourceTypeChartData = Object.entries(summary.optimizationsByResourceType).map(([type, data]) => ({
    name: type.replace('-', ' '),
    optimizations: data.count,
    savings: data.savingsUsd,
    savingsPercent: data.savingsPercent,
  }));

  const savingsTrendData = [
    { month: 'Jan', savings: 8000 },
    { month: 'Feb', savings: 10500 },
    { month: 'Mar', savings: 12000 },
    { month: 'Apr', savings: 15000 },
    { month: 'May', savings: summary.totalMonthlySavingsUsd },
  ];

  return (
    <Box className={classes.root}>
      <Box className={classes.controls}>
        <Typography variant="h4">Resource Optimization Dashboard</Typography>
        
        <FormControlLabel
          control={
            <Switch
              checked={optimizationEnabled}
              onChange={handleOptimizationToggle}
              color="primary"
            />
          }
          label="Auto-Optimization Enabled"
        />

        <FormControl variant="outlined" size="small" style={{ minWidth: 120 }}>
          <InputLabel>Environment</InputLabel>
          <Select
            value={selectedEnvironment}
            onChange={handleEnvironmentChange}
            label="Environment"
          >
            <MenuItem value="all">All Environments</MenuItem>
            <MenuItem value="dev">Development</MenuItem>
            <MenuItem value="test">Test</MenuItem>
            <MenuItem value="staging">Staging</MenuItem>
            <MenuItem value="prod">Production</MenuItem>
          </Select>
        </FormControl>

        <FormControl variant="outlined" size="small" style={{ minWidth: 120 }}>
          <InputLabel>Time Range</InputLabel>
          <Select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value as string)}
            label="Time Range"
          >
            <MenuItem value="7d">Last 7 days</MenuItem>
            <MenuItem value="30d">Last 30 days</MenuItem>
            <MenuItem value="90d">Last 90 days</MenuItem>
          </Select>
        </FormControl>

        {onRefresh && (
          <Button variant="outlined" onClick={onRefresh}>
            Refresh Data
          </Button>
        )}
      </Box>

      {/* Key Metrics */}
      <Grid container spacing={3} style={{ marginBottom: 24 }}>
        <Grid item xs={12} md={3}>
          <Card className={classes.card}>
            <CardContent className={classes.metric}>
              <Typography className={classes.metricValue}>
                {summary.totalResourcesOptimized}
              </Typography>
              <Typography className={classes.metricLabel}>
                Resources Optimized
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={3}>
          <Card className={classes.card}>
            <CardContent className={classes.metric}>
              <Typography className={classes.savingsValue}>
                {summary.totalSavingsPercent.toFixed(1)}%
              </Typography>
              <Typography className={classes.metricLabel}>
                Average Cost Reduction
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={3}>
          <Card className={classes.card}>
            <CardContent className={classes.metric}>
              <Typography className={classes.savingsValue}>
                ${summary.totalMonthlySavingsUsd.toLocaleString()}
              </Typography>
              <Typography className={classes.metricLabel}>
                Monthly Savings
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={3}>
          <Card className={classes.card}>
            <CardContent className={classes.metric}>
              <Typography className={classes.savingsValue}>
                ${(summary.totalMonthlySavingsUsd * 12).toLocaleString()}
              </Typography>
              <Typography className={classes.metricLabel}>
                Projected Annual Savings
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Charts */}
      <Grid container spacing={3} style={{ marginBottom: 24 }}>
        <Grid item xs={12} md={6}>
          <Card className={classes.card}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Optimizations by Environment
              </Typography>
              <Box className={classes.chartContainer}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={environmentChartData}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="optimizations"
                      label={({ name, value }) => `${name}: ${value}`}
                    >
                      {environmentChartData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card className={classes.card}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Savings by Resource Type
              </Typography>
              <Box className={classes.chartContainer}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={resourceTypeChartData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis />
                    <Tooltip
                      formatter={(value, name) => [
                        name === 'savings' ? `$${value}` : value,
                        name === 'savings' ? 'Monthly Savings' : 'Optimizations'
                      ]}
                    />
                    <Legend />
                    <Bar dataKey="optimizations" fill="#8884d8" />
                    <Bar dataKey="savings" fill="#82ca9d" />
                  </BarChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12}>
          <Card className={classes.card}>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Savings Trend
              </Typography>
              <Box className={classes.chartContainer}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={savingsTrendData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip formatter={(value) => [`$${value}`, 'Monthly Savings']} />
                    <Legend />
                    <Line 
                      type="monotone" 
                      dataKey="savings" 
                      stroke="#8884d8" 
                      strokeWidth={3}
                      dot={{ fill: '#8884d8', r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Environment Breakdown */}
      <Grid container spacing={3} style={{ marginBottom: 24 }}>
        {Object.entries(summary.optimizationsByEnvironment).map(([env, data]) => (
          <Grid item xs={12} md={3} key={env}>
            <Card className={classes.card}>
              <CardContent>
                <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                  <Typography variant="h6" style={{ textTransform: 'capitalize' }}>
                    {env}
                  </Typography>
                  <Chip 
                    label={`${data.count} optimized`}
                    size="small"
                    color="primary"
                    className={classes.environmentChip}
                  />
                </Box>
                
                <Typography variant="body2" color="textSecondary" gutterBottom>
                  Average Savings: {data.savingsPercent}%
                </Typography>
                
                <LinearProgress
                  variant="determinate"
                  value={Math.min(data.savingsPercent, 100)}
                  style={{ marginBottom: 8 }}
                />
                
                <Typography variant="h6" color="primary">
                  ${data.savingsUsd.toLocaleString()}/month
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Recent Optimizations Table */}
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Recent Optimizations
          </Typography>
          <TableContainer component={Paper} elevation={0}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Resource</TableCell>
                  <TableCell>Environment</TableCell>
                  <TableCell>Changes</TableCell>
                  <TableCell>Savings</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Applied</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {summary.recentOptimizations.map((optimization, index) => (
                  <TableRow key={index} className={classes.optimizationRow}>
                    <TableCell>
                      <Typography variant="body2" style={{ fontWeight: 'medium' }}>
                        {optimization.originalConfig.name || optimization.originalConfig.id}
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip 
                        label={optimization.environment.environment}
                        size="small"
                        variant="outlined"
                        style={{ textTransform: 'capitalize' }}
                      />
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2">
                        {optimization.changes.length} modifications
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Typography variant="body2" style={{ fontWeight: 'bold', color: '#4caf50' }}>
                        {optimization.estimatedSavings.costReductionPercent}%
                      </Typography>
                      <Typography variant="caption" color="textSecondary">
                        (${optimization.estimatedSavings.monthlySavingsUsd}/mo)
                      </Typography>
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={optimization.requiresApproval ? 'Pending Approval' : 'Auto-Applied'}
                        size="small"
                        color={optimization.requiresApproval ? 'default' : 'primary'}
                      />
                    </TableCell>
                    <TableCell>
                      <Chip
                        label={optimization.applied ? 'Yes' : 'No'}
                        size="small"
                        color={optimization.applied ? 'primary' : 'secondary'}
                        variant={optimization.applied ? 'default' : 'outlined'}
                      />
                    </TableCell>
                  </TableRow>
                ))}
                {summary.recentOptimizations.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} align="center">
                      <Typography variant="body2" color="textSecondary">
                        No recent optimizations found
                      </Typography>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  );
};