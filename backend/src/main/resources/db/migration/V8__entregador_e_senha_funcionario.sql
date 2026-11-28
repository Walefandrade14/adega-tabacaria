ALTER TABLE pedido ADD COLUMN entregador_id BIGINT NULL;
ALTER TABLE pedido ADD CONSTRAINT fk_pedido_entregador FOREIGN KEY (entregador_id) REFERENCES funcionario (id);
ALTER TABLE funcionario ADD COLUMN senha_alterada_em DATETIME NULL;
