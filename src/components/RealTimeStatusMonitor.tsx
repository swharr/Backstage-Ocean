import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Chip,
  Grid,
  LinearProgress,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  IconButton,
  Tooltip,
  Badge,
  Switch,
  FormControlLabel,
  Alert,
} from '@material-ui/core';
import {
  CheckCircle as CheckIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Refresh as RefreshIcon,
  Pause as PauseIcon,
  PlayArrow as PlayIcon,
  Notifications as NotificationIcon,
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  Computer as ComputerIcon,
  Memory as MemoryIcon,
  Storage as StorageIcon,
  NetworkCheck as NetworkIcon,
} from '@material-ui/icons';
import { ClusterMonitor } from '../monitoring/ClusterMonitor';
import type { ClusterMetrics, ClusterHealth } from '../monitoring/ClusterMonitor';

interface RealTimeStatusMonitorProps {
  clusterId: string;
  clusterMonitor: ClusterMonitor;
  refreshInterval?: number;
  enableNotifications?: boolean;
}

interface StatusEvent {
  id: string;
  timestamp: Date;
  type: 'info' | 'warning' | 'error' | 'success';
  title: string;
  message: string;
  resource?: string;
}

interface ResourceStatus {
  name: string;
  type: 'cpu' | 'memory' | 'storage' | 'network';
  current: number;
  threshold: number;
  status: 'healthy' | 'warning' | 'critical';
  trend: 'up' | 'down' | 'stable';
  lastUpdated: Date;
}

const STATUS_COLORS = {
  healthy: '#4caf50',
  warning: '#ff9800',
  critical: '#f44336',
  unknown: '#9e9e9e',
};

const RESOURCE_ICONS = {
  cpu: ComputerIcon,
  memory: MemoryIcon,
  storage: StorageIcon,
  network: NetworkIcon,
};

export const RealTimeStatusMonitor: React.FC<RealTimeStatusMonitorProps> = ({
  clusterId,
  clusterMonitor,
  refreshInterval = 5000, // 5 seconds for real-time
  enableNotifications = false,
}) => {
  const [metrics, setMetrics] = useState<ClusterMetrics | null>(null);
  const [health, setHealth] = useState<ClusterHealth | null>(null);
  const [events, setEvents] = useState<StatusEvent[]>([]);
  const [resourceStatuses, setResourceStatuses] = useState<ResourceStatus[]>([]);
  const [isMonitoring, setIsMonitoring] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [notifications, setNotifications] = useState(enableNotifications);

  const addEvent = useCallback((event: Omit<StatusEvent, 'id'>) => {
    const newEvent: StatusEvent = {
      ...event,
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
    };
    
    setEvents(prev => [newEvent, ...prev.slice(0, 49)]); // Keep last 50 events
    
    // Show browser notification if enabled and permission granted
    if (notifications && event.type === 'error' || event.type === 'warning') {
      if (Notification.permission === 'granted') {
        new Notification(`Spot Ocean Alert: ${event.title}`, {
          body: event.message,
          icon: '/favicon.ico',
        });
      }
    }
  }, [notifications]);

  const updateResourceStatuses = useCallback((newMetrics: ClusterMetrics) => {
    const now = new Date();
    const cpuStatus = newMetrics.cpuUtilization > 0.9 ? 'critical' : 
                    newMetrics.cpuUtilization > 0.7 ? 'warning' : 'healthy';
    const memoryStatus = newMetrics.memoryUtilization > 0.9 ? 'critical' :
                        newMetrics.memoryUtilization > 0.8 ? 'warning' : 'healthy';
    const storageStatus = newMetrics.storageUtilization > 0.95 ? 'critical' :
                         newMetrics.storageUtilization > 0.85 ? 'warning' : 'healthy';
    
    const newResourceStatuses: ResourceStatus[] = [
      {
        name: 'CPU Utilization',
        type: 'cpu',
        current: newMetrics.cpuUtilization * 100,
        threshold: 70,
        status: cpuStatus,
        trend: 'stable', // Would calculate from history
        lastUpdated: now,
      },
      {
        name: 'Memory Utilization',
        type: 'memory',
        current: newMetrics.memoryUtilization * 100,
        threshold: 80,
        status: memoryStatus,
        trend: 'stable', // Would calculate from history
        lastUpdated: now,
      },
      {
        name: 'Storage Utilization',
        type: 'storage',
        current: newMetrics.storageUtilization * 100,
        threshold: 85,
        status: storageStatus,
        trend: 'stable', // Would calculate from history
        lastUpdated: now,
      },
      {
        name: 'Network Throughput',
        type: 'network',
        current: newMetrics.networkThroughputMbps || 0,
        threshold: 1000,
        status: 'healthy',
        trend: 'stable',
        lastUpdated: now,
      },
    ];

    // Check for status changes and generate events
    resourceStatuses.forEach((oldStatus) => {
      const newStatus = newResourceStatuses.find(s => s.name === oldStatus.name);
      if (newStatus && oldStatus.status !== newStatus.status) {
        if (newStatus.status === 'critical') {
          addEvent({
            timestamp: now,
            type: 'error',
            title: `Critical Alert: ${newStatus.name}`,
            message: `${newStatus.name} has reached ${newStatus.current.toFixed(1)}% (threshold: ${newStatus.threshold}%)`,
            resource: newStatus.name,
          });
        } else if (newStatus.status === 'warning' && oldStatus.status === 'healthy') {
          addEvent({
            timestamp: now,
            type: 'warning',
            title: `Warning: ${newStatus.name}`,
            message: `${newStatus.name} is approaching limits at ${newStatus.current.toFixed(1)}%`,
            resource: newStatus.name,
          });
        } else if (newStatus.status === 'healthy' && oldStatus.status !== 'healthy') {
          addEvent({
            timestamp: now,
            type: 'success',
            title: `Resolved: ${newStatus.name}`,
            message: `${newStatus.name} has returned to normal levels`,
            resource: newStatus.name,
          });
        }
      }
    });

    setResourceStatuses(newResourceStatuses);
  }, [resourceStatuses, addEvent]);

  const loadData = useCallback(async () => {
    if (!isMonitoring) return;
    
    try {
      setError(null);
      
      const [metricsData, healthData] = await Promise.all([
        clusterMonitor.collectClusterMetrics(clusterId),
        clusterMonitor.getClusterHealth(clusterId),
      ]);

      setMetrics(metricsData);
      setHealth(healthData);
      setLastUpdate(new Date());
      
      if (metricsData) {
        updateResourceStatuses(metricsData);
      }
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load real-time data';
      setError(errorMessage);
      addEvent({
        timestamp: new Date(),
        type: 'error',
        title: 'Monitoring Error',
        message: errorMessage,
      });
    } finally {
      setLoading(false);
    }
  }, [clusterId, clusterMonitor, isMonitoring, updateResourceStatuses, addEvent]);

  useEffect(() => {
    loadData();
    
    if (isMonitoring) {
      const interval = setInterval(loadData, refreshInterval);
      return () => clearInterval(interval);
    }
  }, [loadData, refreshInterval, isMonitoring]);

  useEffect(() => {
    // Request notification permission if notifications are enabled
    if (notifications && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, [notifications]);

  const handleToggleMonitoring = () => {
    setIsMonitoring(!isMonitoring);
    addEvent({
      timestamp: new Date(),
      type: 'info',
      title: `Monitoring ${!isMonitoring ? 'Started' : 'Stopped'}`,
      message: `Real-time monitoring has been ${!isMonitoring ? 'started' : 'stopped'}`,
    });
  };

  const handleRefresh = () => {
    loadData();
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'healthy':
        return <CheckIcon style={{ color: STATUS_COLORS.healthy }} />;
      case 'warning':
        return <WarningIcon style={{ color: STATUS_COLORS.warning }} />;
      case 'critical':
        return <ErrorIcon style={{ color: STATUS_COLORS.critical }} />;
      default:
        return <WarningIcon style={{ color: STATUS_COLORS.unknown }} />;
    }
  };

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'up':
        return <TrendingUpIcon style={{ color: '#f44336' }} />;
      case 'down':
        return <TrendingDownIcon style={{ color: '#4caf50' }} />;
      default:
        return null;
    }
  };

  const getEventIcon = (type: string) => {
    switch (type) {
      case 'success':
        return <CheckIcon style={{ color: '#4caf50' }} />;
      case 'warning':
        return <WarningIcon style={{ color: '#ff9800' }} />;
      case 'error':
        return <ErrorIcon style={{ color: '#f44336' }} />;
      default:
        return <CheckIcon style={{ color: '#2196f3' }} />;
    }
  };

  const formatPercentage = (value: number) => `${value.toFixed(1)}%`;
  const formatTimestamp = (date: Date) => date.toLocaleTimeString();

  return (
    <Box>
      {/* Header Controls */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography variant="h6">Real-time Status Monitor</Typography>
        <Box display="flex" alignItems="center" gap={1}>
          <FormControlLabel
            control={
              <Switch
                checked={notifications}
                onChange={(e) => setNotifications(e.target.checked)}
                size="small"
              />
            }
            label="Notifications"
          />
          <Tooltip title={isMonitoring ? 'Pause monitoring' : 'Resume monitoring'}>
            <IconButton onClick={handleToggleMonitoring} size="small">
              {isMonitoring ? <PauseIcon /> : <PlayIcon />}
            </IconButton>
          </Tooltip>
          <Tooltip title="Refresh now">
            <IconButton onClick={handleRefresh} size="small" disabled={loading}>
              <RefreshIcon />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>

      {/* Status Indicator */}
      <Box mb={2}>
        {loading ? (
          <LinearProgress />
        ) : (
          <Box display="flex" alignItems="center" gap={2}>
            <Chip
              icon={isMonitoring ? <CheckIcon /> : <PauseIcon />}
              label={isMonitoring ? 'Live' : 'Paused'}
              color={isMonitoring ? 'primary' : 'default'}
              size="small"
            />
            {lastUpdate && (
              <Typography variant="caption" color="textSecondary">
                Last updated: {formatTimestamp(lastUpdate)}
              </Typography>
            )}
            {events.length > 0 && (
              <Badge badgeContent={events.filter(e => e.type === 'error' || e.type === 'warning').length} color="error">
                <NotificationIcon />
              </Badge>
            )}
          </Box>
        )}
      </Box>

      {error && (
        <Alert severity="error" style={{ marginBottom: '16px' }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={2}>
        {/* Resource Status Cards */}
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Resource Status
              </Typography>
              <Grid container spacing={2}>
                {resourceStatuses.map((resource) => {
                  const IconComponent = RESOURCE_ICONS[resource.type];
                  return (
                    <Grid item xs={12} sm={6} key={resource.name}>
                      <Box
                        p={2}
                        border={1}
                        borderColor={STATUS_COLORS[resource.status]}
                        borderRadius={1}
                        bgcolor={`${STATUS_COLORS[resource.status]}08`}
                      >
                        <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
                          <Box display="flex" alignItems="center" gap={1}>
                            <IconComponent style={{ color: STATUS_COLORS[resource.status] }} />
                            <Typography variant="body2" fontWeight="medium">
                              {resource.name}
                            </Typography>
                          </Box>
                          <Box display="flex" alignItems="center" gap={0.5}>
                            {getTrendIcon(resource.trend)}
                            {getStatusIcon(resource.status)}
                          </Box>
                        </Box>
                        <Box mb={1}>
                          <LinearProgress
                            variant="determinate"
                            value={Math.min(resource.current, 100)}
                            style={{
                              backgroundColor: '#e0e0e0',
                              '& .MuiLinearProgress-bar': {
                                backgroundColor: STATUS_COLORS[resource.status],
                              },
                            }}
                          />
                        </Box>
                        <Box display="flex" justifyContent="space-between">
                          <Typography variant="caption">
                            {resource.type === 'network' ? 
                              `${resource.current.toFixed(1)} Mbps` : 
                              formatPercentage(resource.current)
                            }
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            Threshold: {resource.type === 'network' ? 
                              `${resource.threshold} Mbps` : 
                              formatPercentage(resource.threshold)
                            }
                          </Typography>
                        </Box>
                      </Box>
                    </Grid>
                  );
                })}
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        {/* Recent Events */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Recent Events
              </Typography>
              <List dense style={{ maxHeight: 400, overflowY: 'auto' }}>
                {events.length > 0 ? (
                  events.slice(0, 20).map((event) => (
                    <ListItem key={event.id}>
                      <ListItemIcon>
                        {getEventIcon(event.type)}
                      </ListItemIcon>
                      <ListItemText
                        primary={
                          <Typography variant="body2" style={{ 
                            fontWeight: event.type === 'error' || event.type === 'warning' ? 'bold' : 'normal' 
                          }}>
                            {event.title}
                          </Typography>
                        }
                        secondary={
                          <Box>
                            <Typography variant="caption" display="block">
                              {event.message}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              {formatTimestamp(event.timestamp)}
                            </Typography>
                          </Box>
                        }
                      />
                    </ListItem>
                  ))
                ) : (
                  <ListItem>
                    <ListItemText
                      primary="No events"
                      secondary="Real-time events will appear here"
                    />
                  </ListItem>
                )}
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* Cluster Health Overview */}
        {health && (
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Cluster Health Overview
                </Typography>
                <Grid container spacing={3}>
                  <Grid item xs={12} sm={3}>
                    <Box textAlign="center">
                      <Typography variant="h4" style={{ color: STATUS_COLORS[health.overallHealth as keyof typeof STATUS_COLORS] }}>
                        {health.healthScore.toFixed(1)}
                      </Typography>
                      <Typography variant="subtitle1">Health Score</Typography>
                      <Chip
                        label={health.overallHealth}
                        size="small"
                        style={{ 
                          backgroundColor: STATUS_COLORS[health.overallHealth as keyof typeof STATUS_COLORS],
                          color: 'white',
                        }}
                      />
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <Box textAlign="center">
                      <Typography variant="h4">
                        {health.performanceScore.toFixed(1)}
                      </Typography>
                      <Typography variant="subtitle1">Performance</Typography>
                      <Typography variant="body2" color="textSecondary">
                        out of 10
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <Box textAlign="center">
                      <Typography variant="h4">
                        {health.reliabilityScore.toFixed(1)}
                      </Typography>
                      <Typography variant="subtitle1">Reliability</Typography>
                      <Typography variant="body2" color="textSecondary">
                        out of 10
                      </Typography>
                    </Box>
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <Box textAlign="center">
                      <Typography variant="h4" style={{ color: '#4caf50' }}>
                        {formatPercentage(health.costEfficiency)}
                      </Typography>
                      <Typography variant="subtitle1">Cost Efficiency</Typography>
                      <Typography variant="body2" color="textSecondary">
                        optimization level
                      </Typography>
                    </Box>
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        )}
      </Grid>
    </Box>
  );
};