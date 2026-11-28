CREATE TABLE redefinicao_senha (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    cliente_id  BIGINT NOT NULL,
    token_hash  CHAR(64) NOT NULL,
    criado_em   DATETIME NOT NULL,
    expira_em   DATETIME NOT NULL,
    usado_em    DATETIME NULL,
    CONSTRAINT uk_redefinicao_token UNIQUE (token_hash),
    CONSTRAINT fk_redefinicao_cliente FOREIGN KEY (cliente_id) REFERENCES cliente (id) ON DELETE CASCADE
);

CREATE INDEX idx_redefinicao_cliente ON redefinicao_senha (cliente_id, criado_em);
