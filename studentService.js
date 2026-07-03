// studentService.js
// Service layer for student CRUD using existing db.js (IndexedDB)

const StudentService = (function() {
  const STORE_NAME = 'students';

  // Generate next anonymous alias like "익명 학생 A", "익명 학생 B", ...
  function generateNextAlias(existingAliases) {
    const used = new Set(
      existingAliases.map(a => a.replace('익명 학생 ', '').trim())
    );
    const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const generate = num => {
      let res = '';
      num += 1; // 1-indexed
      while (num > 0) {
        num--;
        res = ALPHA[num % 26] + res;
        num = Math.floor(num / 26);
      }
      return res;
    };
    let i = 0;
    while (true) {
      const suffix = generate(i);
      if (!used.has(suffix)) return `익명 학생 ${suffix}`;
      i++;
    }
  }

  // Add a new student to the given period, auto-generating alias
  async function addStudent(currentPeriodId) {
    const students = await db.getAll(STORE_NAME);
    const alias = generateNextAlias(students.map(s => s.alias));
    const now = new Date().toISOString().split('T')[0];
    const newStudent = {
      id: `s_${Date.now()}`,
      periodId: currentPeriodId,
      alias,
      createdAt: now,
      updatedAt: now
    };
    await db.add(STORE_NAME, newStudent);
    return newStudent;
  }

  // Delete a student; optionally also delete all related records
  async function deleteStudent(studentId, deleteRecords = true) {
    if (deleteRecords) {
      const records = await db.getAll('records');
      for (const r of records) {
        if (r.studentId === studentId) {
          await db.delete('records', r.id);
        }
      }
    }
    await db.delete(STORE_NAME, studentId);
  }

  async function getAllStudents() {
    return await db.getAll(STORE_NAME);
  }

  async function getStudentById(id) {
    return await db.get(STORE_NAME, id);
  }

  async function updateStudent(id, updates) {
    const student = await db.get(STORE_NAME, id);
    if (!student) throw new Error('Student not found');
    const updated = { ...student, ...updates, updatedAt: new Date().toISOString().split('T')[0] };
    await db.put(STORE_NAME, updated);
    return updated;
  }

  return {
    addStudent,
    deleteStudent,
    getAllStudents,
    getStudentById,
    updateStudent
  };
})();

if (typeof window !== 'undefined') {
  window.studentService = StudentService;
}
