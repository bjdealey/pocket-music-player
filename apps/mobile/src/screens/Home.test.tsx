import { expect, test } from '@jest/globals';
import { render, screen } from '@testing-library/react-native';
import { productName } from '@pocket-music-player/shared';
import { Home } from './Home';

test('shows the product name as the heading', async () => {
  await render(<Home />);
  expect(screen.getByRole('header', { name: productName })).toBeTruthy();
});
