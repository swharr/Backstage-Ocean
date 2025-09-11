import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  Snackbar,
  Alert,
  AlertTitle,
  IconButton,
  Box,
  Badge,
  Drawer,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Typography,
  Divider,
  Button,
  Chip,
} from '@material-ui/core';
import {
  Notifications as NotificationIcon,
  CheckCircle as SuccessIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
  Delete as DeleteIcon,
  MarkAsUnread as MarkReadIcon,
} from '@material-ui/icons';
import * as winston from 'winston';

export interface NotificationConfig {
  enableBrowserNotifications: boolean;
  enableEmailNotifications: boolean;
  enableSlackNotifications: boolean;
  webhookUrl?: string;
  emailRecipients: string[];
  slackChannel?: string;
  notificationThresholds: {
    cpu: number;
    memory: number;
    storage: number;
    cost: number;
  };
}

export interface NotificationMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message: string;
  timestamp: Date;
  read: boolean;
  persistent: boolean;
  clusterId?: string;
  resourceId?: string;
  actionUrl?: string;
  metadata?: Record<string, any>;
}

interface NotificationContextType {
  notifications: NotificationMessage[];
  unreadCount: number;
  config: NotificationConfig;
  showNotification: (notification: Omit<NotificationMessage, 'id' | 'timestamp' | 'read'>) => void;
  markAsRead: (notificationId: string) => void;
  markAllAsRead: () => void;
  deleteNotification: (notificationId: string) => void;
  clearAll: () => void;
  updateConfig: (config: Partial<NotificationConfig>) => void;
}

const defaultConfig: NotificationConfig = {
  enableBrowserNotifications: false,
  enableEmailNotifications: false,
  enableSlackNotifications: false,
  emailRecipients: [],
  notificationThresholds: {
    cpu: 80,
    memory: 85,
    storage: 90,
    cost: 1000,
  },
};

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

interface NotificationProviderProps {
  children: ReactNode;
  logger?: winston.Logger;
  initialConfig?: Partial<NotificationConfig>;
}

export const NotificationProvider: React.FC<NotificationProviderProps> = ({
  children,
  logger,
  initialConfig = {},
}) => {
  const [notifications, setNotifications] = useState<NotificationMessage[]>([]);
  const [config, setConfig] = useState<NotificationConfig>({
    ...defaultConfig,
    ...initialConfig,
  });
  const [snackbarOpen, setSnackbarOpen] = useState(false);
  const [currentSnackbar, setCurrentSnackbar] = useState<NotificationMessage | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Load persisted notifications from localStorage
  useEffect(() => {
    try {
      const stored = localStorage.getItem('spot-ocean-notifications');
      if (stored) {
        const parsed = JSON.parse(stored);
        setNotifications(parsed.map((n: any) => ({
          ...n,
          timestamp: new Date(n.timestamp),
        })));
      }
    } catch (error) {
      logger?.warn('Failed to load stored notifications:', error);
    }

    // Load config from localStorage
    try {
      const storedConfig = localStorage.getItem('spot-ocean-notification-config');
      if (storedConfig) {
        setConfig((prev: NotificationConfig) => ({ ...prev, ...JSON.parse(storedConfig) }));
      }
    } catch (error) {
      logger?.warn('Failed to load notification config:', error);
    }
  }, [logger]);

  // Persist notifications to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('spot-ocean-notifications', JSON.stringify(notifications));
    } catch (error) {
      logger?.warn('Failed to persist notifications:', error);
    }
  }, [notifications, logger]);

  // Request browser notification permission
  useEffect(() => {
    if (config.enableBrowserNotifications && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, [config.enableBrowserNotifications]);

  const showNotification = (notification: Omit<NotificationMessage, 'id' | 'timestamp' | 'read'>) => {
    const newNotification: NotificationMessage = {
      ...notification,
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      read: false,
    };

    setNotifications((prev: NotificationMessage[]) => [newNotification, ...prev.slice(0, 99)]); // Keep last 100 notifications

    // Show snackbar for non-persistent notifications
    if (!newNotification.persistent) {
      setCurrentSnackbar(newNotification);
      setSnackbarOpen(true);
    }

    // Send browser notification
    if (config.enableBrowserNotifications && Notification.permission === 'granted') {
      sendBrowserNotification(newNotification);
    }

    // Send email notification
    if (config.enableEmailNotifications && config.emailRecipients.length > 0) {
      sendEmailNotification(newNotification);
    }

    // Send Slack notification
    if (config.enableSlackNotifications && config.slackChannel) {
      sendSlackNotification(newNotification);
    }

    // Send webhook notification
    if (config.webhookUrl) {
      sendWebhookNotification(newNotification);
    }

    logger?.info('Notification created:', {
      id: newNotification.id,
      type: newNotification.type,
      title: newNotification.title,
    });
  };

  const sendBrowserNotification = (notification: NotificationMessage) => {
    try {
      const browserNotification = new Notification(notification.title, {
        body: notification.message,
        icon: '/favicon.ico',
        tag: notification.id,
      });

      browserNotification.onclick = () => {
        window.focus();
        if (notification.actionUrl) {
          window.location.href = notification.actionUrl;
        }
        browserNotification.close();
      };

      // Auto-close after 5 seconds
      setTimeout(() => browserNotification.close(), 5000);
    } catch (error) {
      logger?.error('Failed to send browser notification:', error);
    }
  };

  const sendEmailNotification = async (notification: NotificationMessage) => {
    // In a real implementation, this would call your email service API
    try {
      logger?.info('Email notification would be sent:', {
        recipients: config.emailRecipients,
        subject: notification.title,
        body: notification.message,
      });

      // Example API call:
      // await fetch('/api/notifications/email', {
      //   method: 'POST',
      //   headers: { 'Content-Type': 'application/json' },
      //   body: JSON.stringify({
      //     recipients: config.emailRecipients,
      //     subject: notification.title,
      //     body: notification.message,
      //     metadata: notification.metadata,
      //   }),
      // });
    } catch (error) {
      logger?.error('Failed to send email notification:', error);
    }
  };

  const sendSlackNotification = async (notification: NotificationMessage) => {
    // In a real implementation, this would post to Slack webhook
    try {
      logger?.info('Slack notification would be sent:', {
        channel: config.slackChannel,
        title: notification.title,
        message: notification.message,
      });

      // Example Slack webhook call:
      // await fetch(slackWebhookUrl, {
      //   method: 'POST',
      //   headers: { 'Content-Type': 'application/json' },
      //   body: JSON.stringify({
      //     channel: config.slackChannel,
      //     text: notification.title,
      //     attachments: [{
      //       color: notification.type === 'error' ? 'danger' : 
      //             notification.type === 'warning' ? 'warning' : 'good',
      //       fields: [{
      //         title: 'Message',
      //         value: notification.message,
      //         short: false,
      //       }],
      //     }],
      //   }),
      // });
    } catch (error) {
      logger?.error('Failed to send Slack notification:', error);
    }
  };

  const sendWebhookNotification = async (notification: NotificationMessage) => {
    try {
      await fetch(config.webhookUrl!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'spot-ocean-notification',
          notification,
          timestamp: new Date().toISOString(),
        }),
      });
    } catch (error) {
      logger?.error('Failed to send webhook notification:', error);
    }
  };

  const markAsRead = (notificationId: string) => {
    setNotifications((prev: NotificationMessage[]) => 
      prev.map((n: NotificationMessage) => 
        n.id === notificationId ? { ...n, read: true } : n
      )
    );
  };

  const markAllAsRead = () => {
    setNotifications((prev: NotificationMessage[]) => prev.map((n: NotificationMessage) => ({ ...n, read: true })));
  };

  const deleteNotification = (notificationId: string) => {
    setNotifications((prev: NotificationMessage[]) => prev.filter((n: NotificationMessage) => n.id !== notificationId));
  };

  const clearAll = () => {
    setNotifications([]);
  };

  const updateConfig = (newConfig: Partial<NotificationConfig>) => {
    const updatedConfig = { ...config, ...newConfig };
    setConfig(updatedConfig);
    
    try {
      localStorage.setItem('spot-ocean-notification-config', JSON.stringify(updatedConfig));
    } catch (error) {
      logger?.warn('Failed to persist notification config:', error);
    }
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'success': return <SuccessIcon />;
      case 'warning': return <WarningIcon />;
      case 'error': return <ErrorIcon />;
      default: return <InfoIcon />;
    }
  };

  const getNotificationColor = (type: string) => {
    switch (type) {
      case 'success': return '#4caf50';
      case 'warning': return '#ff9800';
      case 'error': return '#f44336';
      default: return '#2196f3';
    }
  };

  const contextValue: NotificationContextType = {
    notifications,
    unreadCount,
    config,
    showNotification,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
    updateConfig,
  };

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
      
      {/* Notification Icon with Badge */}
      <Box position="fixed" top={16} right={16} zIndex={1300}>
        <IconButton
          color="inherit"
          onClick={() => setDrawerOpen(true)}
          style={{ backgroundColor: 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}
        >
          <Badge badgeContent={unreadCount} color="error">
            <NotificationIcon />
          </Badge>
        </IconButton>
      </Box>

      {/* Notifications Drawer */}
      <Drawer
        anchor="right"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        PaperProps={{ style: { width: 400 } }}
      >
        <Box p={2}>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6">Notifications</Typography>
            <Box>
              {unreadCount > 0 && (
                <Button size="small" onClick={markAllAsRead} style={{ marginRight: 8 }}>
                  Mark All Read
                </Button>
              )}
              <Button size="small" onClick={clearAll} color="secondary">
                Clear All
              </Button>
            </Box>
          </Box>
          
          {notifications.length === 0 ? (
            <Box textAlign="center" py={4}>
              <NotificationIcon style={{ fontSize: 48, color: '#ccc' }} />
              <Typography variant="body2" color="textSecondary" style={{ marginTop: 16 }}>
                No notifications
              </Typography>
            </Box>
          ) : (
            <List>
              {notifications.map((notification: NotificationMessage, index: number) => (
                <React.Fragment key={notification.id}>
                  <ListItem
                    style={{
                      backgroundColor: notification.read ? 'transparent' : '#f5f5f5',
                      borderRadius: 4,
                      marginBottom: 8,
                    }}
                  >
                    <ListItemIcon>
                      {getNotificationIcon(notification.type)}
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        <Box display="flex" alignItems="center" gap={1}>
                          <Typography variant="subtitle2" style={{ fontWeight: notification.read ? 'normal' : 'bold' }}>
                            {notification.title}
                          </Typography>
                          <Chip
                            label={notification.type}
                            size="small"
                            style={{
                              backgroundColor: getNotificationColor(notification.type),
                              color: 'white',
                              fontSize: '0.7rem',
                            }}
                          />
                        </Box>
                      }
                      secondary={
                        <Box>
                          <Typography variant="body2" gutterBottom>
                            {notification.message}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            {notification.timestamp.toLocaleString()}
                          </Typography>
                        </Box>
                      }
                    />
                    <Box display="flex" flexDirection="column" gap={1}>
                      {!notification.read && (
                        <IconButton
                          size="small"
                          onClick={() => markAsRead(notification.id)}
                          title="Mark as read"
                        >
                          <MarkReadIcon />
                        </IconButton>
                      )}
                      <IconButton
                        size="small"
                        onClick={() => deleteNotification(notification.id)}
                        title="Delete"
                      >
                        <DeleteIcon />
                      </IconButton>
                    </Box>
                  </ListItem>
                  {index < notifications.length - 1 && <Divider />}
                </React.Fragment>
              ))}
            </List>
          )}
        </Box>
      </Drawer>

      {/* Snackbar for temporary notifications */}
      <Snackbar
        open={snackbarOpen}
        autoHideDuration={6000}
        onClose={() => setSnackbarOpen(false)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        {currentSnackbar && (
          <Alert
            severity={currentSnackbar.type}
            onClose={() => setSnackbarOpen(false)}
            action={
              currentSnackbar.actionUrl && (
                <Button
                  color="inherit"
                  size="small"
                  href={currentSnackbar.actionUrl}
                >
                  View
                </Button>
              )
            }
          >
            <AlertTitle>{currentSnackbar.title}</AlertTitle>
            {currentSnackbar.message}
          </Alert>
        )}
      </Snackbar>
    </NotificationContext.Provider>
  );
};

export const useNotifications = (): NotificationContextType => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};

// Utility functions for common notification patterns
export const NotificationHelpers = {
  success: (title: string, message: string, options?: Partial<NotificationMessage>) => ({
    type: 'success' as const,
    title,
    message,
    persistent: false,
    ...options,
  }),

  warning: (title: string, message: string, options?: Partial<NotificationMessage>) => ({
    type: 'warning' as const,
    title,
    message,
    persistent: true,
    ...options,
  }),

  error: (title: string, message: string, options?: Partial<NotificationMessage>) => ({
    type: 'error' as const,
    title,
    message,
    persistent: true,
    ...options,
  }),

  info: (title: string, message: string, options?: Partial<NotificationMessage>) => ({
    type: 'info' as const,
    title,
    message,
    persistent: false,
    ...options,
  }),

  clusterAlert: (clusterId: string, title: string, message: string, type: 'success' | 'info' | 'warning' | 'error' = 'warning') => ({
    type,
    title,
    message,
    persistent: type === 'error' || type === 'warning',
    clusterId,
    actionUrl: `/spot-ocean/cluster/${clusterId}`,
  }),

  resourceAlert: (resourceId: string, clusterId: string, title: string, message: string, type: 'success' | 'info' | 'warning' | 'error' = 'warning') => ({
    type,
    title,
    message,
    persistent: type === 'error' || type === 'warning',
    clusterId,
    resourceId,
    actionUrl: `/spot-ocean/cluster/${clusterId}/resource/${resourceId}`,
  }),
};