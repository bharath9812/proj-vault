import React from 'react';
import { CategoriesClient } from '@/components/categories/CategoriesClient';

export const metadata = {
  title: 'Engineering Disciplines | Velocis EKMS',
  description: 'Enterprise discipline categories, practice areas, and project coverage.',
};

export default function CategoriesPage() {
  return <CategoriesClient />;
}
