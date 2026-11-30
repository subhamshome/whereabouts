// @vitest-environment jsdom
import { it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';

afterEach(() => { cleanup(); localStorage.clear(); });

it('New game works after playing a whole game to the end', async () => {
  const err = vi.spyOn(console, 'error');
  const user = userEvent.setup();
  render(<App />);
  await user.click(screen.getByLabelText('Flag'));
  await user.click(screen.getByLabelText('Multiple choice'));
  await user.click(screen.getByRole('button', { name: 'Oceania' }));
  await user.click(screen.getByLabelText(/^Territories/));
  await user.click(screen.getByLabelText(/^Disputed/));
  await user.click(screen.getByRole('button', { name: 'Start' }));
  for (let i = 0; i < 100 && !screen.queryByRole('button', { name: 'Home' }); i++) {
    const skip = screen.queryByRole('button', { name: 'Skip' });
    if (skip) await user.click(skip);
    const nxt = screen.queryByRole('button', { name: /^(Next|See results)$/ });
    if (!nxt) break;
    await user.click(nxt);
    if (screen.queryByRole('button', { name: 'Home' })) break;
  }
  const btn = screen.getByRole('button', { name: 'Home' });
  await user.click(btn);
  expect(screen.queryByRole('button', { name: 'Start' })).toBeTruthy();
  expect(err).not.toHaveBeenCalled();
});
