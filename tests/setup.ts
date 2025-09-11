// Jest setup file for test configuration
import '@testing-library/jest-dom';

// Mock window.fetch for all tests
global.fetch = jest.fn();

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

// Mock sessionStorage
const sessionStorageMock = {
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn(),
};
Object.defineProperty(window, 'sessionStorage', {
  value: sessionStorageMock,
});

// Mock Notification API
const mockNotification = jest.fn();
Object.defineProperty(window, 'Notification', {
  value: mockNotification,
  writable: true,
});

Object.defineProperty(Notification, 'permission', {
  value: 'default',
  writable: true,
});

Object.defineProperty(Notification, 'requestPermission', {
  value: jest.fn().mockResolvedValue('granted'),
  writable: true,
});

// Mock ResizeObserver
global.ResizeObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}));

// Mock IntersectionObserver
global.IntersectionObserver = jest.fn().mockImplementation(() => ({
  observe: jest.fn(),
  unobserve: jest.fn(),
  disconnect: jest.fn(),
}));

// Suppress console warnings in tests unless explicitly needed
const originalError = console.error;
const originalWarn = console.warn;

console.error = (...args: any[]) => {
  // Suppress specific warnings that are expected in tests
  const suppressedMessages = [
    'Warning: ReactDOM.render is deprecated',
    'Warning: useLayoutEffect does nothing on the server',
    'Warning: Material-UI',
  ];
  
  const message = args[0]?.toString() || '';
  if (!suppressedMessages.some(suppressed => message.includes(suppressed))) {
    originalError(...args);
  }
};

console.warn = (...args: any[]) => {
  // Suppress specific warnings that are expected in tests
  const suppressedMessages = [
    'Warning: componentWillReceiveProps has been renamed',
    'Warning: componentWillMount has been renamed',
  ];
  
  const message = args[0]?.toString() || '';
  if (!suppressedMessages.some(suppressed => message.includes(suppressed))) {
    originalWarn(...args);
  }
};

// Restore original console methods after each test
afterEach(() => {
  jest.clearAllMocks();
  localStorageMock.getItem.mockReset();
  localStorageMock.setItem.mockReset();
  localStorageMock.removeItem.mockReset();
  localStorageMock.clear.mockReset();
  
  sessionStorageMock.getItem.mockReset();
  sessionStorageMock.setItem.mockReset();
  sessionStorageMock.removeItem.mockReset();
  sessionStorageMock.clear.mockReset();
  
  (fetch as jest.Mock).mockReset();
  mockNotification.mockReset();
});

// Global test timeout
jest.setTimeout(10000);