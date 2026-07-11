package config

import (
	"fmt"
	"os"
)

// Config holds runtime configuration loaded from environment variables.
type Config struct {
	Port           string
	DatabaseURL    string
	NVIDIAAPIKey   string
	NVIDIAEndpoint string
	NVIDIAModel    string
}

// Load reads configuration from the environment and returns a populated Config.
func Load() Config {
	return Config{
		Port:           getEnv("PORT", "8080"),
		DatabaseURL:    getEnv("DATABASE_URL", "postgresql://postgres:postgres@127.0.0.1:5432/app_db"),
		NVIDIAAPIKey:   getEnv("NVIDIA_API_KEY", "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"),
		NVIDIAEndpoint: getEnv("NVIDIA_ENDPOINT", "https://integrate.api.nvidia.com/v1/chat/completions"),
		NVIDIAModel:    getEnv("NVIDIA_MODEL", "qwen/qwen3.5-122b-a10b"),
	}
}

func (c Config) Addr() string {
	return fmt.Sprintf(":%s", c.Port)
}

func getEnv(k, def string) string {
	if v := os.Getenv(k); v != "" {
		return v
	}
	return def
}
