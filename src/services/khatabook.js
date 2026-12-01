import api from './api';

export async function listKhatabookUsers(params = {}) {
  const { data } = await api.get('/khatabook/users', { params });
  return data;
}

export async function createKhatabookUser(payload) {
  const { data } = await api.post('/khatabook/users', payload);
  return data.user;
}

export async function getKhatabookUser(id) {
  const { data } = await api.get(`/khatabook/users/${id}`);
  return data.user;
}

export async function updateKhatabookUser(id, payload) {
  const { data } = await api.put(`/khatabook/users/${id}`, payload);
  return data.user;
}

export async function updateKhatabookUserStatus(id, status) {
  const { data } = await api.patch(`/khatabook/users/${id}/status`, { status });
  return data.user;
}

export async function deleteKhatabookUser(id) {
  const { data } = await api.delete(`/khatabook/users/${id}`);
  return data;
}

export async function listKhatabookUserEntries(userId, params = {}) {
  const { data } = await api.get(`/khatabook/users/${userId}/entries`, { params });
  return data;
}

export async function updateKhatabookEntry(entryId, payload) {
  const { data } = await api.put(`/khatabook/entries/${entryId}`, payload);
  return data.entry;
}

export async function deleteKhatabookEntry(entryId) {
  const { data } = await api.delete(`/khatabook/entries/${entryId}`);
  return data;
}

export async function assignExpenseToKhatabook(payload) {
  const { data } = await api.post('/khatabook/assign-expense', payload);
  return data.entry;
}

export async function getExpenseAssignment(expenseId) {
  const { data } = await api.get(`/khatabook/expense/${expenseId}/assignment`);
  return data;
}

export async function getExpenseAssignmentsBatch(expenseIds) {
  const { data } = await api.post('/khatabook/assignments-by-expenses', { expenseIds });
  return data.assignments || {};
}

export async function listKhatabookUserPayments(userId, params = {}) {
  const { data } = await api.get(`/khatabook/users/${userId}/payments`, { params });
  return data;
}

export async function createKhatabookPayment(userId, payload) {
  const { data } = await api.post(`/khatabook/users/${userId}/payments`, payload);
  return data.payment;
}

export async function updateKhatabookPayment(paymentId, payload) {
  const { data } = await api.put(`/khatabook/payments/${paymentId}`, payload);
  return data.payment;
}

export async function deleteKhatabookPayment(paymentId) {
  const { data } = await api.delete(`/khatabook/payments/${paymentId}`);
  return data;
}
