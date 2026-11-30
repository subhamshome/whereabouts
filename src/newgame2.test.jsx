// @vitest-environment jsdom
import { it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';

afterEach(() => { cleanup(); localStorage.clear(); });

it('keyboard: type, Enter, Enter ... then New game', async () => {
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByLabelText('Flag'));
  await user.click(screen.getByRole('button', { name: 'Oceania' }));
  await user.click(screen.getByLabelText(/^Territories/));
  await user.click(screen.getByLabelText(/^Disputed/));
  await user.click(screen.getByRole('button', { name: 'Start' }));
  for (let i = 0; i < 40 && !screen.queryByRole('button', { name: 'Home' }); i++) {
    await user.keyboard('wrong{Enter}');
    await user.keyboard('{Enter}');
  }
  expect(screen.queryByRole('button', { name: 'Home' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Home' }));
  expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Start' }));
  expect(screen.getByText(/1 of/)).toBeTruthy();
});
