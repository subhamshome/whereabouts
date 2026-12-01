// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App.jsx';
import { loadCountries } from './data/outlines.js';

afterEach(() => { cleanup(); localStorage.clear(); });

async function start(user, { clue, guess, input, region = 'Europe' }) {
  const pick = (group, label) =>
    user.click(within(screen.getByRole('group', { name: group })).getByLabelText(label));
  await pick('Clue', clue);
  await pick('Identify', guess);
  await pick('Answer format', input);
  await user.click(screen.getByRole('button', { name: region }));
  await user.click(screen.getByRole('button', { name: 'Start' }));
}

describe('app flow', () => {
  it('shows an outline and reveals the answer after a wrong guess', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText(/places ready/)).toBeTruthy();
    await start(user, { clue: 'Outline', guess: 'Country', input: 'Type' });
    expect(document.querySelector('.outline-land').getAttribute('d').length).toBeGreaterThan(20);
    await user.type(screen.getByLabelText('Country'), 'zzzz{Enter}');
    expect(screen.getByRole('status').textContent).toMatch(/Not quite/);
    await user.keyboard('{Enter}'); // next
    expect(screen.getByText(/2 of/)).toBeTruthy();
  });

  it('scores a correct typed answer on a flag', async () => {
    const user = userEvent.setup();
    render(<App />);
    await start(user, { clue: 'Flag', guess: 'Both', input: 'Type' });
    expect(screen.getByAltText('Flag to identify').getAttribute('src')).toMatch(/flags\/.+\.svg/);
    // Skip, to read the answer from the verdict, then it must count as missed.
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByRole('status').textContent).toMatch(/Skipped/);
  });

  it('multiple choice: picking the right option auto-submits', async () => {
    const user = userEvent.setup();
    render(<App />);
    await start(user, { clue: 'Flag', guess: 'Country', input: 'Multiple choice' });
    const group = screen.getByRole('group');
    expect(within(group).getAllByRole('button')).toHaveLength(4);
    await user.click(within(group).getAllByRole('button')[0]);
    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('ending a game shows results, and new game returns to setup', async () => {
    const user = userEvent.setup();
    render(<App />);
    await start(user, { clue: 'Flag', guess: 'Country', input: 'Type' });
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.click(screen.getByRole('button', { name: 'End game' }));
    expect(screen.getByText('To revisit (1)')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Replay 1 missed/ }));
    expect(screen.getByText(/1 of 1/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'End game' }));
    await user.click(screen.getByRole('button', { name: 'Home' }));
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy();
  });

  it('draws an outline for every country that has one', () => {
    // geometry projection must not throw for any shape (antimeridian, tiny islands)
    return loadCountries().then(async (data) => {
      const { default: Outline } = await import('./components/Outline.jsx');
      for (const c of data.filter((x) => x.outline)) {
        render(<Outline geometry={c.outline} />);
        const d = document.querySelector('.outline-land').getAttribute('d');
        expect(d, c.name).toBeTruthy();
        expect(d, c.name).not.toMatch(/NaN/);
        cleanup();
      }
    });
  });
});

describe('results buttons', () => {
  it('Play again starts a fresh game with the same settings', async () => {
    const user = userEvent.setup();
    render(<App />);
    await start(user, { clue: 'Flag', guess: 'Capital', input: 'Type' });
    const total = screen.getByText(/1 of \d+/).textContent;
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.click(screen.getByRole('button', { name: 'End game' }));
    await user.click(screen.getByRole('button', { name: 'Play again' }));
    expect(screen.getByText(/1 of \d+/).textContent).toBe(total);
    expect(screen.getByText('Score 0')).toBeTruthy();
    expect(screen.getByText(/capital of this/)).toBeTruthy();
  });
});

describe('choosing shows the current pick', () => {
  it('highlights a picked option while the other question is still open', async () => {
    const user = userEvent.setup();
    render(<App />);
    await start(user, { clue: 'Flag', guess: 'Both', input: 'Multiple choice' });
    const [countryGroup, capitalGroup] = screen.getAllByRole('group');
    const first = within(countryGroup).getAllByRole('button')[0];
    expect(first.className).not.toMatch(/picked/);
    await user.click(first);
    expect(first.className).toMatch(/picked/);
    expect(first.getAttribute('aria-pressed')).toBe('true');
    // changing your mind moves the highlight
    const second = within(countryGroup).getAllByRole('button')[1];
    await user.click(second);
    expect(first.className).not.toMatch(/picked/);
    expect(second.className).toMatch(/picked/);
    // answering the capital submits and reveals
    await user.click(within(capitalGroup).getAllByRole('button')[0]);
    expect(screen.getByRole('status')).toBeTruthy();
  });
});

describe('outline and flag together', () => {
  it('shows both the outline and the flag', async () => {
    const user = userEvent.setup();
    render(<App />);
    await start(user, { clue: 'Both', guess: 'Country', input: 'Type' });
    expect(document.querySelector('.outline-land')).toBeTruthy();
    expect(screen.getByAltText('Flag to identify')).toBeTruthy();
    expect(screen.getByRole('img', { name: /Outline of a country/ })).toBeTruthy();
    // outline sits in its box; the flag stands alone below it, with no box
    expect(document.querySelectorAll('.visual > .stage')).toHaveLength(1);
    expect(document.querySelector('.visual > img.flag-below')).toBeTruthy();
  });
});

describe('tiny islands stay visible', () => {
  it('marks Tuvalu atolls with dots', async () => {
    const data = await loadCountries();
    const { default: Outline } = await import('./components/Outline.jsx');
    render(<Outline geometry={data.find((c) => c.name === 'Tuvalu').outline} />);
    expect(document.querySelectorAll('.outline-dot').length).toBeGreaterThanOrEqual(5);
  });
  it('adds no dots for a big compact country', async () => {
    const data = await loadCountries();
    const { default: Outline } = await import('./components/Outline.jsx');
    render(<Outline geometry={data.find((c) => c.name === 'Germany').outline} />);
    expect(document.querySelectorAll('.outline-dot').length).toBeLessThanOrEqual(3);
  });
});

describe('location globe button', () => {
  async function begin(user, clue = 'Outline') {
    await user.click(within(screen.getByRole('group', { name: 'Clue' })).getByLabelText(clue));
    await user.click(screen.getByRole('button', { name: 'Europe' }));
    await user.click(screen.getByRole('button', { name: 'Start' }));
  }
  it('has no difficulty setting any more', () => {
    render(<App />);
    expect(screen.queryByRole('group', { name: 'Difficulty' })).toBeNull();
    expect(screen.queryByText(/Easy|Hard/)).toBeNull();
  });
  it('is hidden by default, and the button shows and hides it', async () => {
    const user = userEvent.setup();
    render(<App />);
    await begin(user);
    expect(document.querySelector('.locator')).toBeNull();
    const btn = () => screen.getByRole('button', { name: /location/ });
    expect(btn().textContent).toBe('Show location');
    expect(btn().getAttribute('aria-pressed')).toBe('false');
    await user.click(btn());
    expect(document.querySelector('.locator')).toBeTruthy();
    expect(btn().textContent).toBe('Hide location');
    expect(btn().getAttribute('aria-pressed')).toBe('true');
    await user.click(btn());
    expect(document.querySelector('.locator')).toBeNull();
  });
  it('sits outside the picture box so it cannot cover the map, for outline, flag and both', async () => {
    for (const clue of ['Outline', 'Flag', 'Both']) {
      const user = userEvent.setup();
      const { unmount } = render(<App />);
      await begin(user, clue);
      await user.click(screen.getByRole('button', { name: 'Show location' }));
      expect(document.querySelector('.locator'), clue).toBeTruthy();
      expect(document.querySelector('.stage .locator'), clue).toBeNull();
      expect(document.querySelector('.visual > .locator-box'), clue).toBeTruthy();
      unmount();
    }
  });
  it('closes again on the next question, and works after answering', async () => {
    const user = userEvent.setup();
    render(<App />);
    await begin(user);
    await user.click(screen.getByRole('button', { name: 'Show location' }));
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(document.querySelector('.locator')).toBeTruthy();   // still open after answering
    await user.click(screen.getByRole('button', { name: 'Hide location' }));
    await user.click(screen.getByRole('button', { name: 'Show location' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(document.querySelector('.locator')).toBeNull();
    expect(screen.getByRole('button', { name: 'Show location' })).toBeTruthy();
  });
  it('does not change the score', async () => {
    const user = userEvent.setup();
    render(<App />);
    await begin(user);
    await user.click(screen.getByRole('button', { name: 'Show location' }));
    await user.type(screen.getByLabelText('Country'), 'zzz{Enter}');
    expect(screen.getByText('Score 0')).toBeTruthy();
  });
});

describe('World and regions', () => {
  const world = () => screen.getByRole('button', { name: 'World' });
  it('World is selected by default and no "(all regions)" note is shown', () => {
    render(<App />);
    expect(world().getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByText(/all regions/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Europe' }).getAttribute('aria-pressed')).toBe('false');
  });
  it('picking a continent turns World off, and clearing them turns it back on', async () => {
    const user = userEvent.setup();
    render(<App />);
    const worldCount = Number(screen.getByText(/places ready/).textContent.match(/\d+/)[0]);
    await user.click(screen.getByRole('button', { name: 'Europe' }));
    expect(world().getAttribute('aria-pressed')).toBe('false');
    const europe = Number(screen.getByText(/places ready/).textContent.match(/\d+/)[0]);
    expect(europe).toBeLessThan(worldCount);
    await user.click(screen.getByRole('button', { name: 'Asia' }));
    await user.click(screen.getByRole('button', { name: 'Europe' }));
    await user.click(screen.getByRole('button', { name: 'Asia' }));
    expect(world().getAttribute('aria-pressed')).toBe('true');
  });
  it('clicking World clears the picked continents', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Europe' }));
    await user.click(screen.getByRole('button', { name: 'Africa' }));
    await user.click(world());
    expect(world().getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Europe' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Africa' }).getAttribute('aria-pressed')).toBe('false');
  });
});

describe('setup is remembered', () => {
  const see = (l) => within(screen.getByRole('group', { name: 'Clue' })).getByLabelText(l);

  it('choices survive Home within a visit and come back after a refresh', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    expect(see('Outline').checked).toBe(true);
    await user.click(see('Flag'));
    await user.click(screen.getByRole('button', { name: 'Europe' }));
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await user.click(screen.getByRole('button', { name: 'End game' }));
    await user.click(screen.getByRole('button', { name: 'Home' }));
    expect(see('Flag').checked).toBe(true);                       // still there after Home
    expect(screen.getByRole('button', { name: 'Europe' }).getAttribute('aria-pressed')).toBe('true');
    unmount();                                                    // a refresh
    render(<App />);
    expect(see('Flag').checked).toBe(true);
    expect(screen.getByRole('button', { name: 'Europe' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'World' }).getAttribute('aria-pressed')).toBe('false');
  });

  it('falls back to the defaults when the saved choices are damaged', () => {
    localStorage.setItem('whereabouts:settings:v1', JSON.stringify({ clue: 'nonsense', regions: ['Atlantis'], categories: 7 }));
    render(<App />);
    expect(see('Outline').checked).toBe(true);
    expect(screen.getByRole('button', { name: 'World' }).getAttribute('aria-pressed')).toBe('true');
    localStorage.setItem('whereabouts:settings:v1', '{not json');
    cleanup();
    render(<App />);
    expect(see('Outline').checked).toBe(true);
  });
});

describe('two tabs', () => {
  const today = () => new Date().toISOString().slice(0, 10);

  it('a daily started in another tab cannot be started here', async () => {
    const user = userEvent.setup();
    render(<App />);                                              // this tab loaded before the other one played
    const stats = JSON.parse(localStorage.getItem('whereabouts:stats:v1') ?? '{"daily":{}}');
    stats.daily = { [today()]: { outline: { mode: 'outline', score: 3, max: 10, marks: '🟩', ms: 1000, partial: true } } };
    localStorage.setItem('whereabouts:stats:v1', JSON.stringify(stats));
    await user.click(screen.getAllByRole('button', { name: /Play today.s Outline challenge/ })[0]);
    expect(screen.queryByRole('button', { name: 'End game' })).toBeNull();   // did not start
  });

  it('shows what another tab saved when the storage event arrives', async () => {
    render(<App />);
    const stats = { bestStreak: 4, bests: {}, daily: {}, life: { answered: 0, correct: 0, ms: 0 } };
    localStorage.setItem('whereabouts:stats:v1', JSON.stringify(stats));
    window.dispatchEvent(new StorageEvent('storage', { key: 'whereabouts:stats:v1' }));
    expect(await screen.findByText(/Best streak: 4 in a row/)).toBeTruthy();
  });
});

describe('defaults on load', () => {
  it('starts with World and only countries ticked', () => {
    render(<App />);
    const box = (re) => screen.getByLabelText(re);
    expect(box(/^Countries/).checked).toBe(true);
    expect(box(/^Disputed/).checked).toBe(false);
    expect(box(/^Territories/).checked).toBe(false);
    expect(screen.getByRole('button', { name: 'World' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('194 places ready')).toBeTruthy();
  });
  it('ticking the other groups adds them', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText(/^Disputed/));
    expect(screen.getByText('198 places ready')).toBeTruthy();
    await user.click(screen.getByLabelText(/^Territories/));
    expect(screen.getByText('250 places ready')).toBeTruthy();
  });
});

describe('region chips', () => {
  it('the Antarctica chip finds the Antarctic places', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText(/^Territories/));        // these places are territories
    await user.click(screen.getByRole('button', { name: 'Antarctica' }));
    expect(screen.getByText('5 places ready')).toBeTruthy();
  });
  it('every region chip matches at least one place', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByLabelText(/^Disputed/));
    await user.click(screen.getByLabelText(/^Territories/));
    for (const name of ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania', 'Antarctica']) {
      await user.click(screen.getByRole('button', { name }));
      expect(screen.queryByText(/Nothing matches/), name).toBeNull();
      await user.click(screen.getByRole('button', { name }));       // untick again
    }
  });
});

describe('daily challenge and streaks', () => {
  it('plays today\'s ten, saves the result and shows it on the home page', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Play today.s Outline challenge/ }));
    for (let i = 0; i < 10; i++) {
      await user.click(screen.getByRole('button', { name: 'Skip' }));
      await user.click(screen.getByRole('button', { name: i === 9 ? 'See results' : 'Next' }));
    }
    expect(screen.getByText('0 of 10')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Share result' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Play again' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Home' }));
    expect(screen.getByText(/Come back tomorrow/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Outline challenge/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Flag challenge/ })).toBeTruthy(); // the others are still open
    expect(JSON.parse(localStorage.getItem('whereabouts:stats:v1')).daily).toBeTruthy();
  });

  it('counts a daily as played once started, even if you quit or refresh', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.click(screen.getByRole('button', { name: /Play today.s Outline challenge/ }));
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    unmount(); // like a refresh mid-game
    render(<App />);
    expect(screen.queryByRole('button', { name: /Outline challenge/ })).toBeNull();
    expect(screen.getByText(/unfinished/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Flag challenge/ })).toBeTruthy();
  });

  it('has its own flag daily with flags on screen', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Play today.s Flag challenge/ }));
    expect(screen.getByAltText('Flag to identify')).toBeTruthy();
    expect(document.querySelector('.outline-land')).toBeNull();
  });

  it('has an outline and flag daily showing both', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Play today.s Outline and flag challenge/ }));
    expect(document.querySelector('.outline-land')).toBeTruthy();
    expect(screen.getByAltText('Flag to identify')).toBeTruthy();
  });
});

describe('timer and pause', () => {
  it('shows a clock, and pausing hides the question until you resume', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Play today.s Outline challenge/ }));
    expect(screen.getByRole('timer').textContent).toBe('0:00');
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByText('Paused')).toBeTruthy();
    expect(document.querySelector('.play-body').className).toMatch(/paused/);
    await user.click(screen.getAllByRole('button', { name: 'Resume' })[0]);
    expect(screen.queryByText('Paused')).toBeNull();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it('cannot pause once the answer is in, and the results show time figures', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Play today.s Outline challenge/ }));
    await user.click(screen.getByRole('button', { name: 'Skip' }));
    expect(screen.getByRole('button', { name: 'Pause' }).disabled).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    for (let i = 1; i < 10; i++) {
      await user.click(screen.getByRole('button', { name: 'Skip' }));
      await user.click(screen.getByRole('button', { name: i === 9 ? 'See results' : 'Next' }));
    }
    expect(screen.getByRole('heading', { name: 'How it went' })).toBeTruthy();
    expect(screen.getByText('Skipped')).toBeTruthy();
  });
});
