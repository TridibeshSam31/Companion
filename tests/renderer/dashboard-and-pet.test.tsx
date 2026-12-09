import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DashboardApp } from '@renderer/app/DashboardApp';
import { FloatingPetView } from '@renderer/features/pet/FloatingPetView';
import type { CompanionBridgeApi } from '@shared/ipc';

function createMockCompanionApi(): CompanionBridgeApi {
  const snapshot = {
    petVisible: true,
    petMood: 'idle' as const,
    invitationDismissed: false,
    activeSection: 'overview' as const,
  };

  return {
    openDashboard: vi.fn().mockResolvedValue(snapshot),
    navigateDashboard: vi.fn().mockResolvedValue(snapshot),
    showPet: vi.fn().mockResolvedValue(snapshot),
    hidePet: vi.fn().mockResolvedValue({ ...snapshot, petVisible: false }),
    setPetVisible: vi.fn().mockResolvedValue(snapshot),
    setPetMood: vi.fn().mockResolvedValue(snapshot),
    movePetBy: vi.fn().mockResolvedValue({ x: 100, y: 100 }),
    getAppState: vi.fn().mockResolvedValue(snapshot),
    dismissInvitation: vi.fn().mockResolvedValue({
      ...snapshot,
      invitationDismissed: true,
    }),
    acceptInvitation: vi.fn().mockResolvedValue({
      ...snapshot,
      invitationDismissed: true,
      petMood: 'happy',
    }),
    triggerDemoInvitation: vi.fn().mockResolvedValue(snapshot),
    onAppStateChanged: vi.fn(() => () => {}),
    onDashboardNavigate: vi.fn(() => () => {}),
    onInvitationTriggered: vi.fn(() => () => {}),
  };
}

describe('COMPANION Dashboard UI & Interactions', () => {
  it('navigates across all 6 dashboard sections with explicit DEMO labels', () => {
    window.companionApi = undefined;
    render(<DashboardApp />);

    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByText(/Active Computer Time/i)).toBeInTheDocument();
    expect(screen.getAllByText(/DEMO/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Activity' }));
    expect(screen.getByRole('heading', { name: 'Activity' })).toBeInTheDocument();
    expect(screen.getByText(/Demo Session List/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Goals' }));
    expect(screen.getByRole('heading', { name: 'Goals' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Applications' }));
    expect(screen.getByRole('heading', { name: 'Applications' })).toBeInTheDocument();
    expect(screen.getByText('Visual Studio Code')).toBeInTheDocument();
    expect(screen.getByText('Chrome')).toBeInTheDocument();
    expect(screen.getByText('YouTube')).toBeInTheDocument();
    expect(screen.getByText('Discord')).toBeInTheDocument();
    expect(screen.getByText('Terminal')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Insights' }));
    expect(screen.getByRole('heading', { name: 'Insights' })).toBeInTheDocument();
    expect(screen.getByText(/DEMO CONTENT · NO AI ACTIVE/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    expect(screen.getByText(/Real activity tracking is/i)).toBeInTheDocument();
  });

  it('supports full in-memory Goal CRUD interactions', () => {
    render(<DashboardApp initialSection="goals" />);

    // Create a new goal
    fireEvent.click(screen.getByRole('button', { name: /New Goal/i }));
    fireEvent.change(screen.getByLabelText(/Goal Title/i), {
      target: { value: 'Practice TypeScript Generics' },
    });
    fireEvent.change(screen.getByLabelText(/Target Minutes/i), {
      target: { value: '90' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create Goal' }));

    expect(screen.getByText('Practice TypeScript Generics')).toBeInTheDocument();

    // Edit the created goal
    fireEvent.click(
      screen.getByRole('button', { name: 'Edit goal Practice TypeScript Generics' })
    );
    const editForm = screen.getByRole('form', {
      name: 'Edit goal Practice TypeScript Generics',
    });
    fireEvent.change(within(editForm).getByLabelText('Title'), {
      target: { value: 'Master TypeScript Generics' },
    });
    fireEvent.click(within(editForm).getByRole('button', { name: 'Save Changes' }));

    expect(screen.getByText('Master TypeScript Generics')).toBeInTheDocument();

    // Mark completed & delete
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Mark "Master TypeScript Generics" completed',
      })
    );
    expect(
      screen.getByRole('button', {
        name: 'Mark "Master TypeScript Generics" incomplete',
      })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete goal Master TypeScript Generics' })
    );
    expect(
      screen.queryByText('Master TypeScript Generics')
    ).not.toBeInTheDocument();
  });

  it('updates category totals consistently when demo application categories change', () => {
    render(<DashboardApp initialSection="applications" />);

    const youtubeSelect = screen.getByLabelText('Category for YouTube');
    fireEvent.change(youtubeSelect, { target: { value: 'learning' } });

    fireEvent.click(screen.getByRole('button', { name: 'Overview' }));
    // After moving YouTube (50m) from entertainment to learning, Entertainment Time becomes 0m
    expect(screen.getByText('0m')).toBeInTheDocument();
  });

  it('controls pet visibility from Settings and interacts with daily review invitation', async () => {
    const mockApi = createMockCompanionApi();
    window.companionApi = mockApi;

    render(<DashboardApp />);
    await waitFor(() => expect(mockApi.getAppState).toHaveBeenCalledTimes(1));

    // Notification invitation is visible initially
    const inviteRegion = screen.getByRole('complementary', {
      name: 'Daily review invitation',
    });
    expect(
      within(inviteRegion).getByText(
        /Hey! I've been keeping track of your progress today/i
      )
    ).toBeInTheDocument();

    // Click Later to dismiss
    fireEvent.click(within(inviteRegion).getByRole('button', { name: 'Later' }));
    expect(mockApi.dismissInvitation).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole('complementary', { name: 'Daily review invitation' })
    ).not.toBeInTheDocument();

    // Re-trigger via header preview button, then click Show me
    fireEvent.click(
      screen.getByRole('button', { name: /Preview Daily Review Prompt/i })
    );
    expect(mockApi.triggerDemoInvitation).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /Show me/i }));
    expect(mockApi.acceptInvitation).toHaveBeenCalledTimes(1);

    // Settings pet visibility toggle
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const petToggle = screen.getByLabelText('Show floating desktop pet');
    expect(petToggle).toBeChecked();
    fireEvent.click(petToggle);
    expect(mockApi.setPetVisible).toHaveBeenCalledWith(false);
  });

  it('renders custom SVG cat pet and distinguishes click-to-open from drag', async () => {
    const mockApi = createMockCompanionApi();
    window.companionApi = mockApi;

    render(<FloatingPetView />);
    await waitFor(() => expect(mockApi.getAppState).toHaveBeenCalledTimes(1));

    const catImg = screen.getByRole('img', { name: /Orange companion cat/i });
    expect(catImg).toBeInTheDocument();

    const hitbox = screen.getByRole('button', {
      name: /COMPANION desktop pet/i,
    });
    hitbox.setPointerCapture = vi.fn();
    hitbox.hasPointerCapture = vi.fn(() => true);
    hitbox.releasePointerCapture = vi.fn();

    // Click (< 5px movement) opens dashboard
    fireEvent.pointerDown(hitbox, {
      button: 0,
      pointerId: 1,
      screenX: 500,
      screenY: 500,
    });
    fireEvent.pointerUp(hitbox, {
      button: 0,
      pointerId: 1,
      screenX: 501,
      screenY: 501,
    });
    expect(mockApi.openDashboard).toHaveBeenCalledTimes(1);

    // Drag (>= 5px movement) moves window without re-opening dashboard
    fireEvent.pointerDown(hitbox, {
      button: 0,
      pointerId: 2,
      screenX: 500,
      screenY: 500,
    });
    fireEvent.pointerMove(hitbox, {
      pointerId: 2,
      screenX: 530,
      screenY: 520,
    });
    fireEvent.pointerUp(hitbox, {
      button: 0,
      pointerId: 2,
      screenX: 530,
      screenY: 520,
    });

    expect(mockApi.movePetBy).toHaveBeenCalledWith({ deltaX: 30, deltaY: 20 });
    expect(mockApi.openDashboard).toHaveBeenCalledTimes(1);
  });
});
