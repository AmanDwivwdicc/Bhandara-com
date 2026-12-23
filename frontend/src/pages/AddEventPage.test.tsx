import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AddEventPage } from '@/pages/AddEventPage';
import { loggedInAuth, TestProviders } from '@/test/render';

function renderAddPage() {
  return render(
    <MemoryRouter initialEntries={['/add']}>
      <TestProviders auth={loggedInAuth()}>
        <Routes>
          <Route path="/add" element={<AddEventPage />} />
          <Route path="/explore" element={<div>Explore destination</div>} />
          <Route path="/my-events" element={<div>My updates destination</div>} />
          <Route path="/events/:id" element={<div>Event details destination</div>} />
        </Routes>
      </TestProviders>
    </MemoryRouter>,
  );
}

function chooseCategory(name: string) {
  const heading = screen.getByRole('heading', { level: 2, name });
  const card = heading.closest('button');
  expect(card).not.toBeNull();
  fireEvent.click(card as HTMLButtonElement);
}

describe('AddEventPage', () => {
  it('starts with a category step listing all five celebration types', () => {
    renderAddPage();

    expect(screen.getByRole('heading', { name: /What kind of celebration are you sharing/i })).toBeInTheDocument();
    for (const label of ['Bhandara', 'Wedding', 'Reception', 'Sangeet', 'Other']) {
      expect(screen.getByRole('heading', { level: 2, name: label })).toBeInTheDocument();
    }
    // The form itself is not shown until a category is picked.
    expect(screen.queryByLabelText('Event name')).not.toBeInTheDocument();
  });

  it('shows bhandara-specific fields only for Bhandara', () => {
    renderAddPage();
    chooseCategory('Bhandara');

    expect(screen.getByLabelText('Event name')).toBeInTheDocument();
    expect(screen.getByLabelText('Venue name')).toBeInTheDocument();
    expect(screen.getByLabelText(/Date & time/)).toBeInTheDocument();
    expect(screen.getByLabelText('Full venue address')).toBeInTheDocument();

    expect(screen.getByLabelText(/Major dishes/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Approximate crowd/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Family name/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Bride/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Groom/)).not.toBeInTheDocument();
  });

  it('shows family, bride and groom fields for Wedding, Reception and Sangeet', () => {
    renderAddPage();

    for (const category of ['Wedding', 'Reception', 'Sangeet']) {
      chooseCategory(category);

      expect(screen.getByLabelText(/Family name/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Bride/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Groom/)).toBeInTheDocument();
      expect(screen.queryByLabelText(/Major dishes/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Approximate crowd/)).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Change category/i }));
    }
  });

  it('shows neither bhandara nor wedding-specific fields for Other', () => {
    renderAddPage();
    chooseCategory('Other');

    expect(screen.getByLabelText('Event name')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Major dishes/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Family name/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Bride/)).not.toBeInTheDocument();
  });

  it('lets the visitor go back to the category step without losing the page', () => {
    renderAddPage();
    chooseCategory('Bhandara');

    fireEvent.click(screen.getByRole('button', { name: /Change category/i }));
    expect(screen.getByRole('heading', { name: /What kind of celebration are you sharing/i })).toBeInTheDocument();

    chooseCategory('Wedding');
    expect(screen.getByLabelText(/Family name/)).toBeInTheDocument();
  });
});
