// Quick checks in the browser. The server checks again, so never rely on these alone.
export function validateAuth(form, isRegister) {
  const errors = {};
  if (isRegister && form.name.trim().length < 2) errors.name = "Enter your full name (at least 2 characters).";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = "Enter a valid email address.";
  if (isRegister) {
    if (form.password.length < 8) errors.password = "Password must be at least 8 characters.";
    if (form.confirm !== form.password) errors.confirm = "Passwords do not match.";
  } else if (!form.password) {
    errors.password = "Enter your password.";
  }
  return errors;
}
