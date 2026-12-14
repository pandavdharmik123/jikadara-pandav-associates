import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { toISTDateString } from '../utils/istDate';

/**
 * Fetch all Upad records with optional filters
 */
export const useUpads = (filters = {}) => {
  const { userName = '', startDate = '', endDate = '', fyStartDate = '', fyEndDate = '', search = '' } = filters;
  const sDate = toISTDateString(startDate);
  const eDate = toISTDateString(endDate);
  const fySDate = toISTDateString(fyStartDate);
  const fyEDate = toISTDateString(fyEndDate);
  return useQuery({
    queryKey: ['upads', userName, sDate, eDate, fySDate, fyEDate, search],
    queryFn: async () => {
      const params = {};
      if (userName && userName !== 'ALL') params.userName = userName;
      if (sDate) params.startDate = sDate;
      if (eDate) params.endDate = eDate;
      if (fySDate) params.fyStartDate = fySDate;
      if (fyEDate) params.fyEndDate = fyEDate;
      if (search) params.search = search;

      const { data } = await api.get('/upad', { params });
      return data;
    },
  });
};

/**
 * Create a new Upad entry
 */
export const useCreateUpad = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload) => {
      const { data } = await api.post('/upad', payload);
      return data.upad;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['upads'] });
      queryClient.invalidateQueries({ queryKey: ['upadUsers'] });
    },
  });
};

/**
 * Update an existing Upad entry
 */
export const useUpdateUpad = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...payload }) => {
      const { data } = await api.put(`/upad/${id}`, payload);
      return data.upad;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['upads'] });
      queryClient.invalidateQueries({ queryKey: ['upadUsers'] });
    },
  });
};

/**
 * Delete an Upad entry
 */
export const useDeleteUpad = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id) => {
      const { data } = await api.delete(`/upad/${id}`);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['upads'] });
      queryClient.invalidateQueries({ queryKey: ['recycleBin'] });
    },
  });
};

/**
 * Fetch page-local Upad users for the logged-in user
 */
export const useUpadUsers = () => {
  return useQuery({
    queryKey: ['upadUsers'],
    queryFn: async () => {
      const { data } = await api.get('/upad/users');
      return data?.users || [];
    },
  });
};

/**
 * Create a page-local Upad user
 */
export const useCreateUpadUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name) => {
      const { data } = await api.post('/upad/users', { name });
      return data.user;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['upadUsers'] });
    },
  });
};

/**
 * Rename a page-local Upad user
 */
export const useUpdateUpadUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, name }) => {
      const { data } = await api.put(`/upad/users/${id}`, { name });
      return data.user;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['upadUsers'] });
      queryClient.invalidateQueries({ queryKey: ['upads'] });
    },
  });
};

/**
 * Remove a page-local Upad user
 */
export const useDeleteUpadUser = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id) => {
      const { data } = await api.delete(`/upad/users/${id}`);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['upadUsers'] });
    },
  });
};
