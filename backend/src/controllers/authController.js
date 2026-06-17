const bcrypt = require("bcryptjs");
const { successResponse } = require("../utils/apiResponse");
const { signToken } = require("../utils/jwt");
const { bcryptRounds } = require("../config/env");
const User = require("../models/User");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function badRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function issueToken(user) {
  return signToken({ sub: String(user._id), email: user.email, role: user.role });
}

/** POST /api/auth/register  { email, password, name? } */
async function register(req, res) {
  const { email, password, name } = req.body || {};

  if (!email || !EMAIL_RE.test(email)) {
    throw badRequest("A valid email is required.");
  }
  if (!password || password.length < 8) {
    throw badRequest("Password must be at least 8 characters.");
  }

  const existing = await User.findOne({ email: email.toLowerCase() }).lean();
  if (existing) {
    const error = new Error("An account with this email already exists.");
    error.statusCode = 409;
    throw error;
  }

  const passwordHash = await bcrypt.hash(password, bcryptRounds);
  const user = await User.create({
    email: email.toLowerCase(),
    passwordHash,
    name: name || "",
  });

  const token = issueToken(user);
  return res
    .status(201)
    .json(successResponse({ token, user: user.toPublicJSON() }, "Account created."));
}

/** POST /api/auth/login  { email, password } */
async function login(req, res) {
  const { email, password } = req.body || {};
  if (!email || !password) {
    throw badRequest("Email and password are required.");
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  // Constant-ish failure path: same error whether email or password is wrong.
  const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!ok) {
    const error = new Error("Invalid email or password.");
    error.statusCode = 401;
    throw error;
  }

  const token = issueToken(user);
  return res
    .status(200)
    .json(successResponse({ token, user: user.toPublicJSON() }, "Logged in."));
}

/** GET /api/auth/me  (authenticated) */
async function me(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 404;
    throw error;
  }
  return res.status(200).json(successResponse({ user: user.toPublicJSON() }, "Current user."));
}

module.exports = { register, login, me };
