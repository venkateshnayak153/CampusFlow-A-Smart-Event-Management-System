import { isEmail, isNonEmptyString } from '../middlewares/validate.js';

const emailList = (value) => Array.isArray(value) && value.every((e) => isEmail(e));

export function validateSubmitClub(req) {
  const errors = [];
  const { name, facultyEmails, organiserEmails } = req.body || {};

  if (!isNonEmptyString(name) || name.trim().length < 2) {
    errors.push({ field: 'name', message: 'Club name must be at least 2 characters long' });
  }

  // Faculty coordinators are optional: the faculty member creating the club is used when none are given.
  if (facultyEmails !== undefined && (!emailList(facultyEmails) || facultyEmails.length > 2)) {
    errors.push({ field: 'facultyEmails', message: 'Give up to 2 valid faculty emails' });
  }

  if (!emailList(organiserEmails) || organiserEmails.length < 1 || organiserEmails.length > 10) {
    errors.push({ field: 'organiserEmails', message: 'Assign 1 to 10 student organisers by valid email' });
  }

  return errors;
}

export function validateAddOrganiser(req) {
  const errors = [];
  const { email } = req.body || {};

  if (!isEmail(email)) {
    errors.push({ field: 'email', message: 'Valid organiser email is required' });
  }

  return errors;
}

export function validateReason(req) {
  const errors = [];
  const { reason } = req.body || {};

  if (!isNonEmptyString(reason) || reason.trim().length < 5) {
    errors.push({ field: 'reason', message: 'Reason must be at least 5 characters long' });
  }

  return errors;
}
