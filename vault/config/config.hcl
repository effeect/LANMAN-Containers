storage "file" {
  path = "/vault/data2/"
}

api_addr = "http://vault:8200"

listener "tcp" {
  address     = "0.0.0.0:8200"
  tls_disable = true
}

disable_mlock = true
ui = true