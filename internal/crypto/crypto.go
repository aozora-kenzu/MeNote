package crypto

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"io"
	"strings"

	"golang.org/x/crypto/pbkdf2"
)

const (
	pbkdf2Iterations = 120000
	keyLength        = 32
	saltLength       = 16
)

var (
	ErrInvalidPassword = errors.New("incorrect password or PIN")
	ErrCorruptPayload  = errors.New("invalid encrypted payload")
)

func deriveKey(secret string, salt []byte) []byte {
	return pbkdf2.Key([]byte(secret), salt, pbkdf2Iterations, keyLength, sha256.New)
}

// EncryptText encrypts plaintext using AES-256-GCM with a PBKDF2-SHA256 derived key.
func EncryptText(plaintext, password string) (cipherB64, saltB64 string, err error) {
	if password == "" {
		return "", "", errors.New("password cannot be empty")
	}

	salt := make([]byte, saltLength)
	if _, err := io.ReadFull(rand.Reader, salt); err != nil {
		return "", "", fmt.Errorf("failed to generate random salt: %w", err)
	}

	key := deriveKey(password, salt)
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", "", err
	}

	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", "", err
	}

	nonce := make([]byte, gcm.NonceSize())
	if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
		return "", "", fmt.Errorf("failed to generate random nonce: %w", err)
	}

	sealed := gcm.Seal(nonce, nonce, []byte(plaintext), nil)
	return base64.StdEncoding.EncodeToString(sealed), base64.StdEncoding.EncodeToString(salt), nil
}

// DecryptText decrypts an AES-256-GCM payload created by EncryptText.
func DecryptText(cipherB64, saltB64, password string) (string, error) {
	if password == "" {
		return "", ErrInvalidPassword
	}

	salt, err := base64.StdEncoding.DecodeString(saltB64)
	if err != nil || len(salt) < 8 {
		return "", ErrCorruptPayload
	}

	raw, err := base64.StdEncoding.DecodeString(cipherB64)
	if err != nil {
		return "", ErrCorruptPayload
	}

	key := deriveKey(password, salt)
	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}

	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}

	nonceSize := gcm.NonceSize()
	if len(raw) < nonceSize {
		return "", ErrCorruptPayload
	}

	nonce, ciphertext := raw[:nonceSize], raw[nonceSize:]
	plaintext, err := gcm.Open(nil, nonce, ciphertext, nil)
	if err != nil {
		return "", ErrInvalidPassword
	}

	return string(plaintext), nil
}

// HashPIN hashes an app PIN/password with a random salt for secure verification.
func HashPIN(pin string) (string, error) {
	if strings.TrimSpace(pin) == "" {
		return "", errors.New("PIN cannot be empty")
	}

	salt := make([]byte, saltLength)
	if _, err := io.ReadFull(rand.Reader, salt); err != nil {
		return "", err
	}

	hash := deriveKey(pin, salt)
	return base64.StdEncoding.EncodeToString(salt) + ":" + base64.StdEncoding.EncodeToString(hash), nil
}

// VerifyPIN verifies a PIN against a stored salt:hash string in constant time.
func VerifyPIN(pin, stored string) bool {
	parts := strings.SplitN(stored, ":", 2)
	if len(parts) != 2 {
		return false
	}

	salt, err := base64.StdEncoding.DecodeString(parts[0])
	if err != nil {
		return false
	}
	expected, err := base64.StdEncoding.DecodeString(parts[1])
	if err != nil {
		return false
	}

	actual := deriveKey(pin, salt)
	return subtle.ConstantTimeCompare(actual, expected) == 1
}
