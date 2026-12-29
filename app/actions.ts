'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

export const signOut = async () => {
  const cookieStore = await cookies();
  cookieStore.delete('jwt');

  redirect('/');
};

export const endRejectedSession = async () => {
  const cookieStore = await cookies();
  cookieStore.delete('jwt');

  redirect('/auth');
};
