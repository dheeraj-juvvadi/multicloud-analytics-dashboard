import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ForecastModal from './ForecastModal';

describe('ForecastModal', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('moves focus into the dialog and closes on Escape', async () => {
    const onClose = vi.fn();
    render(
      <ForecastModal
        forecast={{
          recommendationText: 'Protect delivery reliability.',
          chartData: [{ metric: 'Revenue', now: 100, then: 120 }],
          deltas: { revenuePct: 20 },
        }}
        loading={false}
        onClose={onClose}
        onCommit={() => {}}
        onRefresh={() => {}}
        onRollback={() => {}}
        open
      />,
    );

    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await waitFor(() => expect(screen.getByLabelText('Close forecast')).toHaveFocus());

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps Tab focus inside the dialog', () => {
    render(
      <ForecastModal
        forecast={{ chartData: [] }}
        loading={false}
        onClose={() => {}}
        onCommit={() => {}}
        onRefresh={() => {}}
        onRollback={() => {}}
        open
      />,
    );
    const controls = screen.getAllByRole('button');

    controls.at(-1).focus();
    fireEvent.keyDown(document, { key: 'Tab' });

    expect(document.activeElement).toBe(controls[0]);
  });
});
