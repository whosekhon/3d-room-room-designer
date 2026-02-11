-- Create the database if it doesn't exist
CREATE DATABASE IF NOT EXISTS room_designer;
USE room_designer;

-- Users table to store authentication details
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  is_verified TINYINT(1) NOT NULL DEFAULT 0, -- 0 = not verified, 1 = verified
  created_at DATETIME NOT NULL
);

-- Token table for email verification
CREATE TABLE IF NOT EXISTS email_verify_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token VARCHAR(255) UNIQUE NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
