// app/page.tsx
import { redirect } from 'next/navigation';

export default function RootPage() {
  // Redirige directo al login
  redirect('/login');
}