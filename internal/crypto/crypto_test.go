package crypto

import (
	"encoding/base64"
	"errors"
	"strings"
	"testing"
)

func TestEncryptDecryptRoundTrip(t *testing.T) {
	cases := []struct {
		name      string
		plaintext string
		password  string
	}{
		{name: "ascii", plaintext: "Catatan rahasia MeNote", password: "strong-password-123"},
		{name: "utf8 and emoji", plaintext: "Rahasia 🔐✨ — 日本語 & Bahasa Indonesia", password: "kunci-rahasia"},
		{name: "empty plaintext", plaintext: "", password: "secret"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			cipherB64, saltB64, err := EncryptText(tc.plaintext, tc.password)
			if err != nil {
				t.Fatalf("EncryptText() unexpected error: %v", err)
			}
			if cipherB64 == "" || saltB64 == "" {
				t.Fatalf("EncryptText() returned empty output")
			}

			got, err := DecryptText(cipherB64, saltB64, tc.password)
			if err != nil {
				t.Fatalf("DecryptText() unexpected error: %v", err)
			}
			if got != tc.plaintext {
				t.Fatalf("DecryptText() = %q, want %q", got, tc.plaintext)
			}
		})
	}
}

func TestEncryptProducesUniqueCiphertextAndSalt(t *testing.T) {
	plaintext := "identical secret content"
	password := "same-password"

	c1, s1, err := EncryptText(plaintext, password)
	if err != nil {
		t.Fatalf("first EncryptText() error: %v", err)
	}
	c2, s2, err := EncryptText(plaintext, password)
	if err != nil {
		t.Fatalf("second EncryptText() error: %v", err)
	}

	if s1 == s2 {
		t.Fatalf("expected different random salts, got identical %q", s1)
	}
	if c1 == c2 {
		t.Fatalf("expected different ciphertexts, got identical %q", c1)
	}
}

func TestEncryptDecryptErrors(t *testing.T) {
	if _, _, err := EncryptText("hello", ""); err == nil {
		t.Fatal("EncryptText() with empty password should fail")
	}

	cipherB64, saltB64, err := EncryptText("rahasia", "correct-pass")
	if err != nil {
		t.Fatalf("setup EncryptText() error: %v", err)
	}

	if _, err := DecryptText(cipherB64, saltB64, ""); !errors.Is(err, ErrInvalidPassword) {
		t.Fatalf("empty password error = %v, want ErrInvalidPassword", err)
	}

	if _, err := DecryptText(cipherB64, saltB64, "wrong-pass"); !errors.Is(err, ErrInvalidPassword) {
		t.Fatalf("wrong password error = %v, want ErrInvalidPassword", err)
	}

	if _, err := DecryptText(cipherB64, "!!!not-base64!!!", "correct-pass"); !errors.Is(err, ErrCorruptPayload) {
		t.Fatalf("corrupt base64 salt error = %v, want ErrCorruptPayload", err)
	}

	if _, err := DecryptText("!!!not-base64!!!", saltB64, "correct-pass"); !errors.Is(err, ErrCorruptPayload) {
		t.Fatalf("corrupt base64 cipher error = %v, want ErrCorruptPayload", err)
	}

	shortSalt := base64.StdEncoding.EncodeToString([]byte("1234"))
	if _, err := DecryptText(cipherB64, shortSalt, "correct-pass"); !errors.Is(err, ErrCorruptPayload) {
		t.Fatalf("short salt error = %v, want ErrCorruptPayload", err)
	}

	shortCipher := base64.StdEncoding.EncodeToString([]byte("short"))
	if _, err := DecryptText(shortCipher, saltB64, "correct-pass"); !errors.Is(err, ErrCorruptPayload) {
		t.Fatalf("short cipher error = %v, want ErrCorruptPayload", err)
	}
}

func TestHashAndVerifyPIN(t *testing.T) {
	stored, err := HashPIN("123456")
	if err != nil {
		t.Fatalf("HashPIN() unexpected error: %v", err)
	}
	if !strings.Contains(stored, ":") {
		t.Fatalf("HashPIN() = %q, expected salt:hash format", stored)
	}

	if !VerifyPIN("123456", stored) {
		t.Fatal("VerifyPIN() returned false for valid PIN")
	}
	if VerifyPIN("654321", stored) {
		t.Fatal("VerifyPIN() returned true for wrong PIN")
	}
	if VerifyPIN("", stored) {
		t.Fatal("VerifyPIN() returned true for empty PIN")
	}
}

func TestHashPINErrorsAndMalformedStored(t *testing.T) {
	for _, blank := range []string{"", "   ", "\t\n"} {
		if _, err := HashPIN(blank); err == nil {
			t.Fatalf("HashPIN(%q) should fail", blank)
		}
	}

	malformed := []string{
		"",
		"nocolon",
		"!!!:validbase64==",
		base64.StdEncoding.EncodeToString([]byte("salt")) + ":!!!",
	}
	for _, m := range malformed {
		if VerifyPIN("1234", m) {
			t.Fatalf("VerifyPIN() returned true for malformed stored hash %q", m)
		}
	}
}
