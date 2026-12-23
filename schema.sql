# Study Buddy - MySQL Database Schema
# Run this script in MySQL Workbench or CLI:
#   mysql -u root -p < database/schema.sql

CREATE DATABASE IF NOT EXISTS study_buddy
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE study_buddy;

-- 1. Users table (Email + hashed password authentication & preferences)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(120) DEFAULT '',
  study_goal VARCHAR(255) DEFAULT 'Ace my exams with smart practice',
  theme ENUM('light', 'dark') DEFAULT 'light',
  default_quiz_count TINYINT DEFAULT 5,
  token_saver TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Study Chats (shown in sidebar history)
CREATE TABLE IF NOT EXISTS chats (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(255) NOT NULL DEFAULT 'New Study Chat',
  active_topic VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_chats_user_updated (user_id, updated_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Uploaded Documents (PDFs, images via OCR, pasted notes)
CREATE TABLE IF NOT EXISTS documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  chat_id INT NOT NULL,
  user_id INT NOT NULL,
  filename VARCHAR(255) NOT NULL,
  file_type ENUM('pdf', 'image', 'text') NOT NULL DEFAULT 'text',
  extraction_method VARCHAR(50) NOT NULL DEFAULT 'text',
  raw_char_count INT NOT NULL DEFAULT 0,
  compressed_char_count INT NOT NULL DEFAULT 0,
  extracted_text LONGTEXT,
  compressed_text LONGTEXT,
  topics_json TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_docs_chat (chat_id),
  INDEX idx_docs_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Chat Messages (conversation thread inside each history item)
CREATE TABLE IF NOT EXISTS messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  chat_id INT NOT NULL,
  role ENUM('user', 'assistant', 'system') NOT NULL,
  content LONGTEXT NOT NULL,
  message_type ENUM('text', 'document', 'format_prompt', 'quiz', 'result', 'improvement') NOT NULL DEFAULT 'text',
  metadata_json LONGTEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
  INDEX idx_messages_chat (chat_id, created_at ASC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Generated Quizzes (5-6 questions per quiz)
CREATE TABLE IF NOT EXISTS quizzes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  chat_id INT NOT NULL,
  user_id INT NOT NULL,
  document_id INT DEFAULT NULL,
  title VARCHAR(255) NOT NULL,
  source_topic VARCHAR(255) DEFAULT '',
  question_format ENUM('mcq', '2_marker', '5_marker', 'revision') NOT NULL,
  question_count TINYINT NOT NULL DEFAULT 5,
  status ENUM('in_progress', 'completed') NOT NULL DEFAULT 'in_progress',
  correct_count INT NOT NULL DEFAULT 0,
  wrong_count INT NOT NULL DEFAULT 0,
  total_marks FLOAT NOT NULL DEFAULT 0,
  awarded_marks FLOAT NOT NULL DEFAULT 0,
  accuracy FLOAT NOT NULL DEFAULT 0,
  review_json LONGTEXT,
  tokens_used INT NOT NULL DEFAULT 0,
  tokens_saved INT NOT NULL DEFAULT 0,
  generation_mode VARCHAR(32) NOT NULL DEFAULT 'local_fallback',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL DEFAULT NULL,
  FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE SET NULL,
  INDEX idx_quizzes_chat (chat_id),
  INDEX idx_quizzes_user (user_id, created_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Quiz Questions
CREATE TABLE IF NOT EXISTS quiz_questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id INT NOT NULL,
  question_index TINYINT NOT NULL,
  topic VARCHAR(160) NOT NULL DEFAULT 'General',
  question_text TEXT NOT NULL,
  options_json TEXT,
  correct_answer TEXT NOT NULL,
  key_points_json TEXT,
  explanation TEXT,
  max_marks FLOAT NOT NULL DEFAULT 1,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  INDEX idx_questions_quiz (quiz_id, question_index ASC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Quiz Attempts (user answers + grading per question)
CREATE TABLE IF NOT EXISTS quiz_attempts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  quiz_id INT NOT NULL,
  user_id INT NOT NULL,
  question_id INT NOT NULL,
  user_answer LONGTEXT,
  is_correct TINYINT(1) NOT NULL DEFAULT 0,
  marks_awarded FLOAT NOT NULL DEFAULT 0,
  feedback TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (question_id) REFERENCES quiz_questions(id) ON DELETE CASCADE,
  UNIQUE KEY uq_attempt_quiz_question (quiz_id, question_id),
  INDEX idx_attempts_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Topic Explanations (detailed improvement notes, cached per topic + notes hash)
CREATE TABLE IF NOT EXISTS topic_explanations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  chat_id INT DEFAULT NULL,
  quiz_id INT DEFAULT NULL,
  topic VARCHAR(255) NOT NULL,
  notes_hash VARCHAR(64) NOT NULL DEFAULT 'none',
  notes_filename VARCHAR(255) DEFAULT NULL,
  explanation_json LONGTEXT NOT NULL,
  tokens_used INT NOT NULL DEFAULT 0,
  tokens_saved INT NOT NULL DEFAULT 0,
  generation_mode VARCHAR(32) NOT NULL DEFAULT 'local_fallback',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE SET NULL,
  FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE SET NULL,
  INDEX idx_topic_exp_lookup (user_id, topic(100), notes_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Token Cache (avoids re-spending LLM tokens for identical compressed prompts)
CREATE TABLE IF NOT EXISTS token_cache (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cache_key VARCHAR(64) NOT NULL UNIQUE,
  cache_type ENUM('quiz', 'explanation', 'grade') NOT NULL,
  response_json LONGTEXT NOT NULL,
  tokens_saved INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_token_cache_key (cache_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
