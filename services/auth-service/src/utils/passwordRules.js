

const COMMON_PASSWORDS = new Set([
  "password", "password1", "password12", "password123", "passw0rd", "p@ssword",
  "p@ssw0rd", "12345678", "123456789", "1234567890", "123456", "1234567",
  "12345", "87654321", "11111111", "00000000", "123123123", "12341234",
  "123454321", "qwerty", "qwerty123", "qwertyui", "qwertyuiop", "asdfghjk",
  "asdfghjkl", "zxcvbnm", "1q2w3e4r", "1q2w3e4r5t", "qazwsxedc", "abc12345",
  "abcd1234", "abcdefgh", "abcdefg1", "iloveyou", "iloveyou1", "letmein",
  "welcome", "welcome1", "welcome123", "admin", "admin123", "administrator",
  "root", "toor", "login", "master", "monkey", "dragon", "football",
  "baseball", "basketball", "superman", "batman", "trustno1", "sunshine",
  "princess", "starwars", "whatever", "shadow", "michael", "jennifer",
  "charlie", "jordan", "hunter", "freedom", "secret", "changeme", "default",
  "guest", "test", "test1234", "testing", "testtest", "hello", "hello123",
  "helloworld", "banana", "bananas", "banana123", "bananabattle", "nepal",
  "nepal123", "bedford", "bedfordshire", "university", "student",
  "student123", "computer", "internet", "google", "facebook", "minecraft",
  "pokemon", "naruto", "liverpool", "arsenal", "chelsea", "manchester",
  "cricket", "mobile", "samsung", "apple", "iphone"
]);


function weakPasswordReason(username, password) {
  const lower = password.toLowerCase();
  const name = String(username || "").toLowerCase();

  if (name && lower.includes(name)) {
    return "Your password must not contain your username.";
  }

  if (/^(.)\1+$/.test(password)) {
    return "Your password cannot be one character repeated.";
  }


  const base = lower.replace(/[0-9!@#$%^&*._-]+$/, "");

  if (COMMON_PASSWORDS.has(lower) || (base.length >= 4 && COMMON_PASSWORDS.has(base))) {
    return "That password is too common. Please choose a less predictable one.";
  }

  return null;
}



const PASSWORD_MIN = 8;
const PASSWORD_MAX = 20;



function passwordStructureProblem(password) {
  if (!/[A-Z]/.test(password)) {
    return "Your password needs at least one capital letter.";
  }

  if (!/[0-9]/.test(password)) {
    return "Your password needs at least one number.";
  }

  return null;
}

module.exports = {
  weakPasswordReason,
  passwordStructureProblem,
  PASSWORD_MIN,
  PASSWORD_MAX
};
