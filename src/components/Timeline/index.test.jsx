import React from 'react';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';

import { pushTimelineRange } from '../../actions';
import { createInitialState } from '../../initialState';
import { seek } from '../../timeline/playback';
import Timeline from '.';

vi.mock('../../actions', () => ({ pushTimelineRange: vi.fn(() => ({ type: 'range' })) }));
vi.mock('../../timeline/playback', () => ({ seek: vi.fn(() => ({ type: 'seek' })) }));
vi.mock('../../timeline', () => ({ currentOffset: () => 0 }));

const route = { log_id: 'log', fullname: 'route', duration: 1000, events: [], start_time_utc_millis: 0 };

function fire(type, target, pageX, timeStamp) {
  const event = createEvent[type](target);
  Object.defineProperties(event, { button: { value: 0 }, pageX: { value: pageX }, timeStamp: { value: timeStamp } });
  fireEvent(target, event);
}

function drag({ from, to, duration }) {
  const state = { ...createInitialState('/'), zoom: { start: 0, end: 1000 } };
  const store = { getState: () => state, subscribe: () => () => {}, dispatch: vi.fn() };
  render(<Provider store={store}><Timeline route={route} hasRuler /></Provider>);

  const ruler = screen.getByRole('slider', { name: 'Drive timeline' });
  ruler.getBoundingClientRect = () => ({ x: 0, left: 0, width: 1000 });
  fire('pointerDown', ruler, from, 1000);
  fire('pointerMove', ruler, to, 1000 + duration);
  fire('pointerUp', ruler, to, 1000 + duration);
}

describe('timeline ruler', () => {
  beforeEach(() => vi.clearAllMocks());

  it('seeks on click', () => {
    drag({ from: 300, to: 300, duration: 50 });
    expect(seek).toHaveBeenCalledExactlyOnceWith(300);
    expect(pushTimelineRange).not.toHaveBeenCalled();
  });

  it('seeks instead of zooming when the pointer moves during a quick click', () => {
    drag({ from: 300, to: 320, duration: 100 });
    expect(seek).toHaveBeenCalledExactlyOnceWith(320);
    expect(pushTimelineRange).not.toHaveBeenCalled();
  });

  it('zooms on a held drag', () => {
    drag({ from: 300, to: 600, duration: 400 });
    expect(pushTimelineRange).toHaveBeenCalledExactlyOnceWith('log', 300, 600, true);
  });
});
