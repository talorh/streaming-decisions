/** The film API's genres, in the order Browse shows them. */
export const GENRES: Readonly<Record<string, string>> = {
	comedy: "Comedy", drama: "Drama", family: "Family", action: "Action", crime: "Crime", documentary: "Documentary", animation: "Animation",
	thriller: "Thriller", scifi: "Sci-fi", fantasy: "Fantasy", adventure: "Adventure", mystery: "Mystery", romance: "Romance", horror: "Horror",
	reality: "Reality", history: "History", music: "Music", war: "War", western: "Western", talk: "Talk show", news: "News",
};
export const isGenre = (id: string): boolean => Object.hasOwn(GENRES, id);
export const genreName = (id: string): string => (isGenre(id) ? GENRES[id] ?? id : id);
