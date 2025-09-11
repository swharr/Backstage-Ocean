import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { 
  NotificationProvider, 
  useNotifications, 
  NotificationHelpers 
} from '../src/notifications/NotificationService';
import * as winston from 'winston';

// Mock browser Notification API
const mockNotification = jest.fn();
Object.defineProperty(window, 'Notification', {
  value: mockNotification,
  writable: true,
});

Object.defineProperty(Notification, 'permission', {
  value: 'granted',
  writable: true,
});

Object.defineProperty(Notification, 'requestPermission', {
  value: jest.fn().mockResolvedValue('granted'),
  writable: true,
});

// Mock localStorage
const localStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
};
Object.defineProperty(window, 'localStorage', {
  value: localStorageMock,
});

// Mock fetch for webhook notifications
global.fetch = jest.fn();

// Test component that uses notifications
const TestComponent: React.FC = () => {
  const { 
    notifications, 
    unreadCount, 
    showNotification, 
    markAsRead, 
    markAllAsRead, 
    deleteNotification, 
    clearAll,
    config,
    updateConfig
  } = useNotifications();

  return (
    <div>
      <div data-testid="unread-count">{unreadCount}</div>
      <div data-testid="notification-count">{notifications.length}</div>
      
      <button 
        data-testid="add-success"
        onClick={() => showNotification({
          type: 'success',
          title: 'Test Success',
          message: 'This is a success message',
          persistent: false,
        })}
      >
        Add Success
      </button>
      
      <button 
        data-testid="add-error"
        onClick={() => showNotification({
          type: 'error',
          title: 'Test Error',
          message: 'This is an error message',
          persistent: true,
        })}
      >
        Add Error
      </button>
      
      <button 
        data-testid="mark-all-read"
        onClick={markAllAsRead}
      >
        Mark All Read
      </button>
      
      <button 
        data-testid="clear-all"
        onClick={clearAll}
      >
        Clear All
      </button>
      
      {notifications.map((notification, index) => (
        <div key={notification.id} data-testid={`notification-${index}`}>
          <span>{notification.title}</span>
          <span>{notification.message}</span>
          <span data-testid={`read-status-${index}`}>{notification.read ? 'read' : 'unread'}</span>
          <button 
            onClick={() => markAsRead(notification.id)}
            data-testid={`mark-read-${index}`}
          >
            Mark Read
          </button>
          <button 
            onClick={() => deleteNotification(notification.id)}
            data-testid={`delete-${index}`}
          >
            Delete
          </button>
        </div>
      ))}
      
      <div data-testid="browser-notifications-enabled">
        {config.enableBrowserNotifications ? 'enabled' : 'disabled'}
      </div>
      
      <button 
        data-testid="enable-browser-notifications"
        onClick={() => updateConfig({ enableBrowserNotifications: true })}
      >
        Enable Browser Notifications
      </button>
    </div>
  );
};

describe('NotificationService', () => {
  let mockLogger: winston.Logger;

  beforeEach(() => {
    jest.clearAllMocks();
    localStorageMock.getItem.mockReturnValue(null);
    
    mockLogger = winston.createLogger({
      level: 'silent',
      transports: [],
    });

    mockNotification.mockClear();
    (fetch as jest.Mock).mockClear();
  });

  describe('NotificationProvider', () => {
    it('should render children and provide notification context', () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      expect(screen.getByTestId('unread-count')).toHaveTextContent('0');
      expect(screen.getByTestId('notification-count')).toHaveTextContent('0');
    });

    it('should initialize with custom configuration', () => {
      const initialConfig = {
        enableBrowserNotifications: true,
        enableEmailNotifications: true,
        emailRecipients: ['test@example.com'],
      };

      render(
        <NotificationProvider initialConfig={initialConfig}>
          <TestComponent />
        </NotificationProvider>
      );

      expect(screen.getByTestId('browser-notifications-enabled')).toHaveTextContent('enabled');
    });

    it('should load persisted notifications from localStorage', () => {
      const storedNotifications = JSON.stringify([
        {
          id: 'stored-1',
          type: 'info',
          title: 'Stored Notification',
          message: 'This was stored',
          timestamp: '2023-01-01T00:00:00.000Z',
          read: false,
          persistent: false,
        },
      ]);

      localStorageMock.getItem.mockReturnValue(storedNotifications);

      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      expect(screen.getByTestId('notification-count')).toHaveTextContent('1');
      expect(screen.getByTestId('unread-count')).toHaveTextContent('1');
    });
  });

  describe('notification management', () => {
    it('should add new notifications', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-success'));

      await waitFor(() => {
        expect(screen.getByTestId('notification-count')).toHaveTextContent('1');
        expect(screen.getByTestId('unread-count')).toHaveTextContent('1');
      });

      expect(screen.getByText('Test Success')).toBeInTheDocument();
      expect(screen.getByText('This is a success message')).toBeInTheDocument();
    });

    it('should handle different notification types', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-success'));
      fireEvent.click(screen.getByTestId('add-error'));

      await waitFor(() => {
        expect(screen.getByTestId('notification-count')).toHaveTextContent('2');
      });

      expect(screen.getByText('Test Success')).toBeInTheDocument();
      expect(screen.getByText('Test Error')).toBeInTheDocument();
    });

    it('should mark notifications as read', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-success'));

      await waitFor(() => {
        expect(screen.getByTestId('unread-count')).toHaveTextContent('1');
      });

      fireEvent.click(screen.getByTestId('mark-read-0'));

      await waitFor(() => {
        expect(screen.getByTestId('unread-count')).toHaveTextContent('0');
        expect(screen.getByTestId('read-status-0')).toHaveTextContent('read');
      });
    });

    it('should mark all notifications as read', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-success'));
      fireEvent.click(screen.getByTestId('add-error'));

      await waitFor(() => {
        expect(screen.getByTestId('unread-count')).toHaveTextContent('2');
      });

      fireEvent.click(screen.getByTestId('mark-all-read'));

      await waitFor(() => {
        expect(screen.getByTestId('unread-count')).toHaveTextContent('0');
      });
    });

    it('should delete individual notifications', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-success'));
      fireEvent.click(screen.getByTestId('add-error'));

      await waitFor(() => {
        expect(screen.getByTestId('notification-count')).toHaveTextContent('2');
      });

      fireEvent.click(screen.getByTestId('delete-0'));

      await waitFor(() => {
        expect(screen.getByTestId('notification-count')).toHaveTextContent('1');
      });
    });

    it('should clear all notifications', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-success'));
      fireEvent.click(screen.getByTestId('add-error'));

      await waitFor(() => {
        expect(screen.getByTestId('notification-count')).toHaveTextContent('2');
      });

      fireEvent.click(screen.getByTestId('clear-all'));

      await waitFor(() => {
        expect(screen.getByTestId('notification-count')).toHaveTextContent('0');
      });
    });
  });

  describe('browser notifications', () => {
    it('should send browser notifications when enabled', async () => {
      render(
        <NotificationProvider initialConfig={{ enableBrowserNotifications: true }}>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-error'));

      await waitFor(() => {
        expect(mockNotification).toHaveBeenCalledWith('Test Error', {
          body: 'This is an error message',
          icon: '/favicon.ico',
          tag: expect.any(String),
        });
      });
    });

    it('should not send browser notifications when disabled', async () => {
      render(
        <NotificationProvider initialConfig={{ enableBrowserNotifications: false }}>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-error'));

      await waitFor(() => {
        expect(screen.getByTestId('notification-count')).toHaveTextContent('1');
      });

      expect(mockNotification).not.toHaveBeenCalled();
    });

    it('should request notification permission when enabling', async () => {
      Object.defineProperty(Notification, 'permission', {
        value: 'default',
        writable: true,
      });

      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('enable-browser-notifications'));

      await waitFor(() => {
        expect(Notification.requestPermission).toHaveBeenCalled();
      });
    });
  });

  describe('webhook notifications', () => {
    it('should send webhook notifications when configured', async () => {
      (fetch as jest.Mock).mockResolvedValue({ ok: true });

      render(
        <NotificationProvider initialConfig={{ 
          webhookUrl: 'https://webhook.example.com/alerts' 
        }}>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-error'));

      await waitFor(() => {
        expect(fetch).toHaveBeenCalledWith('https://webhook.example.com/alerts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: expect.stringContaining('Test Error'),
        });
      });
    });

    it('should handle webhook failures gracefully', async () => {
      (fetch as jest.Mock).mockRejectedValue(new Error('Network error'));

      const logSpy = jest.spyOn(mockLogger, 'error');

      render(
        <NotificationProvider 
          logger={mockLogger}
          initialConfig={{ 
            webhookUrl: 'https://webhook.example.com/alerts' 
          }}
        >
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-error'));

      await waitFor(() => {
        expect(logSpy).toHaveBeenCalledWith(
          'Failed to send webhook notification:',
          expect.any(Error)
        );
      });
    });
  });

  describe('persistence', () => {
    it('should persist notifications to localStorage', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-success'));

      await waitFor(() => {
        expect(localStorageMock.setItem).toHaveBeenCalledWith(
          'spot-ocean-notifications',
          expect.stringContaining('Test Success')
        );
      });
    });

    it('should persist configuration changes', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('enable-browser-notifications'));

      await waitFor(() => {
        expect(localStorageMock.setItem).toHaveBeenCalledWith(
          'spot-ocean-notification-config',
          expect.stringContaining('enableBrowserNotifications')
        );
      });
    });

    it('should handle localStorage errors gracefully', () => {
      localStorageMock.setItem.mockImplementation(() => {
        throw new Error('Storage quota exceeded');
      });

      const logSpy = jest.spyOn(mockLogger, 'warn');

      render(
        <NotificationProvider logger={mockLogger}>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-success'));

      expect(logSpy).toHaveBeenCalledWith(
        'Failed to persist notifications:',
        expect.any(Error)
      );
    });
  });

  describe('configuration management', () => {
    it('should update configuration', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      expect(screen.getByTestId('browser-notifications-enabled')).toHaveTextContent('disabled');

      fireEvent.click(screen.getByTestId('enable-browser-notifications'));

      await waitFor(() => {
        expect(screen.getByTestId('browser-notifications-enabled')).toHaveTextContent('enabled');
      });
    });

    it('should validate threshold values', () => {
      const TestConfigComponent: React.FC = () => {
        const { updateConfig } = useNotifications();
        
        return (
          <button onClick={() => updateConfig({
            notificationThresholds: {
              cpu: -10, // Invalid negative value
              memory: 150, // Invalid > 100 value
              storage: 90,
              cost: 1000,
            }
          })}>
            Update Invalid Config
          </button>
        );
      };

      render(
        <NotificationProvider>
          <TestConfigComponent />
        </NotificationProvider>
      );

      // Should handle invalid configuration gracefully
      fireEvent.click(screen.getByText('Update Invalid Config'));
      // Component should still be functional
      expect(screen.getByText('Update Invalid Config')).toBeInTheDocument();
    });
  });

  describe('NotificationHelpers', () => {
    it('should create success notifications', () => {
      const notification = NotificationHelpers.success('Success!', 'Operation completed');
      
      expect(notification.type).toBe('success');
      expect(notification.title).toBe('Success!');
      expect(notification.message).toBe('Operation completed');
      expect(notification.persistent).toBe(false);
    });

    it('should create error notifications', () => {
      const notification = NotificationHelpers.error('Error!', 'Something went wrong');
      
      expect(notification.type).toBe('error');
      expect(notification.title).toBe('Error!');
      expect(notification.message).toBe('Something went wrong');
      expect(notification.persistent).toBe(true);
    });

    it('should create warning notifications', () => {
      const notification = NotificationHelpers.warning('Warning!', 'Check this out');
      
      expect(notification.type).toBe('warning');
      expect(notification.title).toBe('Warning!');
      expect(notification.message).toBe('Check this out');
      expect(notification.persistent).toBe(true);
    });

    it('should create cluster alerts', () => {
      const notification = NotificationHelpers.clusterAlert(
        'o-12345',
        'High CPU Usage',
        'CPU usage is above 90%',
        'warning'
      );
      
      expect(notification.type).toBe('warning');
      expect(notification.clusterId).toBe('o-12345');
      expect(notification.actionUrl).toBe('/spot-ocean/cluster/o-12345');
      expect(notification.persistent).toBe(true);
    });

    it('should create resource alerts', () => {
      const notification = NotificationHelpers.resourceAlert(
        'ols-12345',
        'o-67890',
        'Launch Spec Issue',
        'Launch spec needs attention',
        'error'
      );
      
      expect(notification.type).toBe('error');
      expect(notification.resourceId).toBe('ols-12345');
      expect(notification.clusterId).toBe('o-67890');
      expect(notification.actionUrl).toBe('/spot-ocean/cluster/o-67890/resource/ols-12345');
      expect(notification.persistent).toBe(true);
    });
  });

  describe('notification limits', () => {
    it('should limit the number of stored notifications', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      // Add more than 100 notifications
      for (let i = 0; i < 105; i++) {
        fireEvent.click(screen.getByTestId('add-success'));
      }

      await waitFor(() => {
        // Should cap at 100 notifications
        expect(screen.getByTestId('notification-count')).toHaveTextContent('100');
      });
    });
  });

  describe('error handling', () => {
    it('should handle malformed stored notifications', () => {
      localStorageMock.getItem.mockReturnValue('invalid json');

      const logSpy = jest.spyOn(mockLogger, 'warn');

      render(
        <NotificationProvider logger={mockLogger}>
          <TestComponent />
        </NotificationProvider>
      );

      expect(logSpy).toHaveBeenCalledWith(
        'Failed to load stored notifications:',
        expect.any(SyntaxError)
      );
    });

    it('should handle missing useNotifications context', () => {
      const TestWithoutProvider: React.FC = () => {
        try {
          useNotifications();
          return <div>Should not reach here</div>;
        } catch (error) {
          return <div data-testid="error">Context error</div>;
        }
      };

      render(<TestWithoutProvider />);
      
      expect(screen.getByTestId('error')).toBeInTheDocument();
    });
  });

  describe('notification drawer', () => {
    it('should render notification drawer', () => {
      render(
        <NotificationProvider>
          <div>Test content</div>
        </NotificationProvider>
      );

      // Notification icon should be present
      expect(document.querySelector('[data-testid="notifications-button"]')).toBeInTheDocument();
    });

    it('should show unread count badge', async () => {
      render(
        <NotificationProvider>
          <TestComponent />
        </NotificationProvider>
      );

      fireEvent.click(screen.getByTestId('add-error'));

      await waitFor(() => {
        const badge = document.querySelector('.MuiBadge-badge');
        expect(badge).toHaveTextContent('1');
      });
    });
  });
});