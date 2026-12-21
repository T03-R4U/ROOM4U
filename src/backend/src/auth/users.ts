import type { Pool } from 'pg';

export interface OwnProfile {
  id: string;
  email: string;
  fullName: string;
  role: 'Student' | 'Administrator';
  studentCode: string | null;
  phone: string | null;
}

export function createFindProfile(pool: Pool) {
  return async (uid: string): Promise<OwnProfile | null> => {
    const { rows } = await pool.query<OwnProfile>(
      `SELECT id, email, full_name AS "fullName", role, student_code AS "studentCode", phone
       FROM public.users
       WHERE firebase_uid = $1`,
      [uid],
    );
    return rows[0] ?? null;
  };
}
