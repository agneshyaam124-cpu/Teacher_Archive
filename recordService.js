// recordService.js
// Service layer for record CRUD using existing db.js (IndexedDB)

const RecordService = (function() {
  const STORE_NAME = 'records';

  async function addRecord(record) {
    // record should contain studentId, date, category, content, action, createdAt, updatedAt
    const now = new Date().toISOString().split('T')[0];
    const newRecord = {
      id: `r_${Date.now()}`,
      ...record,
      createdAt: now,
      updatedAt: now
    };
    await db.add(STORE_NAME, newRecord);
    return newRecord;
  }

  async function updateRecord(recordId, updates) {
    const existing = await db.get(STORE_NAME, recordId);
    if (!existing) return null;
    const updated = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString().split('T')[0]
    };
    await db.put(STORE_NAME, updated);
    return updated;
  }

  async function deleteRecord(recordId) {
    await db.delete(STORE_NAME, recordId);
  }

  async function getRecordsByStudent(studentId) {
    const all = await db.getAll(STORE_NAME);
    const filtered = all.filter(r => r.studentId === studentId);
    // sort descending by date (latest first)
    filtered.sort((a, b) => b.date.localeCompare(a.date));
    return filtered;
  }

  async function getAllRecords() {
    return await db.getAll(STORE_NAME);
  }

  return {
    addRecord,
    updateRecord,
    deleteRecord,
    getRecordsByStudent,
    getAllRecords
  };
})();

// expose globally
window.recordService = RecordService;
