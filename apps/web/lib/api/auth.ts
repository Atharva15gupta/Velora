import { axiosInstance } from '@/lib/axios';

// Authentication itself is handled by Clerk; this only updates the backend profile.
export const updateUser = async (payload: { firstName: string; lastName: string; email?: string }) => {
  const { data } = await axiosInstance.patch('/auth/user', payload);
  return data.user;
};
