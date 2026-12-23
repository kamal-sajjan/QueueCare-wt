/**
 * Acquires a MySQL named lock per clinic appointment date so concurrent
 * bookings or walk-in registrations cannot produce duplicate tokens.
 */
export async function withBookingLock(connection, appointmentDate, task) {
  const lockName = `cueuecare_booking_${appointmentDate}`;
  const [lockResult] = await connection.execute(
    'SELECT GET_LOCK(?, 10) AS lock_acquired',
    [lockName]
  );

  if (Number(lockResult[0]?.lock_acquired) !== 1) {
    const busyError = new Error('Appointment booking is busy. Please try again.');
    busyError.statusCode = 503;
    throw busyError;
  }

  try {
    return await task();
  } finally {
    try {
      await connection.execute('SELECT RELEASE_LOCK(?)', [lockName]);
    } catch (releaseError) {
      console.error('Appointment lock release error:', releaseError);
    }
  }
}

/**
 * Generates the next clinic-wide sequential queue token (Q001, Q002, ...)
 * for a given YYYY-MM-DD appointment date.
 */
export async function generateNextToken(connection, appointmentDate) {
  const [rows] = await connection.execute(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(token, 2) AS UNSIGNED)), 0) AS maxToken
     FROM appointments
     WHERE appointment_date = ?`,
    [appointmentDate]
  );

  const nextNumber = Number(rows[0]?.maxToken || 0) + 1;
  return `Q${String(nextNumber).padStart(3, '0')}`;
}
