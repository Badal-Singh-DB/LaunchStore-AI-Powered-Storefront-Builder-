package store

// SlugifyPublic is an exported wrapper around the unexported slugify helper
// so other packages can use it without duplication.
func SlugifyPublic(s string) string { return slugify(s) }

// RandomShortPublic is an exported wrapper around the unexported randomShort
// helper so other packages can reuse the same short id strategy.
func RandomShortPublic() string { return randomShort() }
