export type Cargo = 'DONO' | 'CAIXA' | 'ESTOQUE' | 'ENTREGADOR';

export interface Funcionario {
  id: number;
  nome: string;
  cargo: Cargo;
  usuario: string;
  ativo: boolean;
}

export interface FuncionarioCadastro {
  nome: string;
  cpf: string;
  cargo: Cargo;
  usuario: string;
  senha: string;
}

export interface Horario {
  diaSemana: number;
  nomeDia: string;
  horaAbertura: string;
  horaFechamento: string;
  aceitaDelivery: boolean;
}

export interface TaxaEntrega {
  id: number;
  bairro: string;
  cepPrefixo: string | null;
  valor: number;
}

export interface TaxaEntregaCadastro {
  bairro: string;
  cepPrefixo: string | null;
  valor: number;
}

export interface Configuracao {
  chave: string;
  valor: string;
}

export interface Fornecedor {
  id: number;
  razaoSocial: string;
  cnpj: string;
  telefone: string | null;
  email: string | null;
}

export interface FornecedorCadastro {
  razaoSocial: string;
  cnpj: string;
  telefone: string | null;
  email: string | null;
}

export interface ComboItem {
  produtoId: number;
  produtoNome: string;
  quantidade: number;
}

export interface Combo {
  id: number;
  nome: string;
  descontoPercentual: number | null;
  descontoValorFixo: number | null;
  ativo: boolean;
  itens: ComboItem[];
}

export interface ComboCadastro {
  nome: string;
  descontoPercentual: number | null;
  descontoValorFixo: number | null;
  ativo: boolean;
  itens: { produtoId: number; quantidade: number }[];
}

export interface VendaBalcao {
  clienteCpf: string | null;
  itens: { produtoId: number; quantidade: number }[];
  formaPagamento: 'CARTAO_CREDITO' | 'CARTAO_DEBITO' | 'PIX' | 'DINHEIRO';
  documentoConferido: boolean;
}
