import { Pedido, StatusPedido, TipoEntrega, clientePodeCancelar, proximoStatus } from './pedido';

function pedido(status: StatusPedido, tipoEntrega: TipoEntrega = 'DELIVERY'): Pedido {
  return { status, tipoEntrega } as Pedido;
}

describe('andamento do pedido', () => {
  it('entrega passa por separação, saída e conclusão', () => {
    expect(proximoStatus(pedido('PAGO'))).toBe('EM_SEPARACAO');
    expect(proximoStatus(pedido('EM_SEPARACAO'))).toBe('EM_ENTREGA');
    expect(proximoStatus(pedido('EM_ENTREGA'))).toBe('CONCLUIDO');
  });

  it('retirada vai da separação direto para concluído', () => {
    expect(proximoStatus(pedido('EM_SEPARACAO', 'RETIRADA'))).toBe('CONCLUIDO');
  });

  it('sem pagamento ou finalizado não anda', () => {
    for (const status of ['ABERTO', 'AGUARDANDO_PAGAMENTO', 'CONCLUIDO', 'CANCELADO'] as StatusPedido[]) {
      expect(proximoStatus(pedido(status))).withContext(status).toBeNull();
    }
  });

  it('cliente só cancela antes da separação', () => {
    expect(clientePodeCancelar(pedido('AGUARDANDO_PAGAMENTO'))).toBeTrue();
    expect(clientePodeCancelar(pedido('PAGO'))).toBeTrue();
    expect(clientePodeCancelar(pedido('EM_SEPARACAO'))).toBeFalse();
    expect(clientePodeCancelar(pedido('CONCLUIDO'))).toBeFalse();
  });
});
