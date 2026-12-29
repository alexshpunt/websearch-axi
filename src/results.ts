export interface Page {
  title: string;
  url: string;
  snippet?: string;
  date?: string;
}

export interface Image {
  title: string;
  url: string;
  page?: string;
  size?: string;
}
