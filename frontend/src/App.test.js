import { render, screen } from '@testing-library/react';
import App from './App';

afterEach(() => { delete global.fetch; });

test('shows the loading screen while the race calendar loads', () => {
  global.fetch = jest.fn(() => new Promise(() => {}));
  render(<App />);
  expect(screen.getByText(/Loading race calendar/i)).toBeInTheDocument();
});

test('says so when the API is unreachable', async () => {
  global.fetch = jest.fn(() => Promise.reject(new TypeError('Failed to fetch')));
  render(<App />);
  expect(await screen.findByText(/Couldn't reach the race data server/i)).toBeInTheDocument();
  expect(screen.getByText('Failed to fetch')).toBeInTheDocument();
});
