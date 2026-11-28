export type Perfil = 'CLIENTE' | 'DONO' | 'CAIXA' | 'ENTREGADOR' | 'ESTOQUE';

export interface Sessao {
  tipo: string;
  expiraEm: string;
  nome: string;
  perfil: Perfil;
}

export interface CadastroCliente {
  nome: string;
  cpf: string | null;
  dataNascimento: string;
  email: string;
  senha: string;
  telefone: string | null;
  aceiteTermos: boolean;
}
