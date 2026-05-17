import { useEffect, useState } from 'react';
import { Country } from './types';

export const useWorldMap = () => {
    const [countries, setCountries] = useState<Country[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchMap = async () => {
            try {
                // Using a geojson file that contains country borders
                const response = await fetch('https://raw.githubusercontent.com/johan/world.geo.json/master/countries.geo.json');
                const data = await response.json();
                
                const parsedCountries = data.features
                    .map((f: any, index: number) => ({
                        id: f.id && f.id !== '-99' ? f.id : `custom-${f.properties.name}-${index}`,
                        name: f.properties.name,
                        geometry: f.geometry
                    }))
                    .filter((c: Country) => c.name && c.geometry)
                    .sort((a: Country, b: Country) => a.name.localeCompare(b.name));

                const worldCountry: Country = {
                    id: "WORLD",
                    name: "🌐 Whole World",
                    geometry: {
                        type: "GeometryCollection",
                        geometries: data.features
                            .filter((f: any) => f.id !== "ATA" && f.properties.name !== "Antarctica")
                            .map((f: any) => f.geometry)
                            .filter(Boolean)
                    }
                };
                
                setCountries([worldCountry, ...parsedCountries]);
            } catch (error) {
                console.error("Failed to load map data", error);
            } finally {
                setLoading(false);
            }
        };

        fetchMap();
    }, []);

    return { countries, loading };
};
