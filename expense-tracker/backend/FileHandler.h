#ifndef FILE_HANDLER_H
#define FILE_HANDLER_H

#include <fstream>
#include <vector>
#include <string>

class FileHandler
{
public:
    static void append(const std::string &path, const std::string &line)
    {
        std::ofstream file(path, std::ios::app);
        if (!file.is_open())
        {
            std::cerr << "❌ Cannot open file: " << path << "\n";
            return;
        }
        file << line << "\n";
        file.close();
    }

    static std::vector<std::string> readAll(const std::string &path)
    {
        std::ifstream file(path);
        std::vector<std::string> lines;
        std::string line;

        while (getline(file, line))
        {
            lines.push_back(line);
        }
        return lines;
    }

    static void overwrite(const std::string &path,
                          const std::vector<std::string> &lines)
    {
        std::ofstream file(path, std::ios::trunc);
        for (const auto &l : lines)
        {
            file << l << "\n";
        }
        file.close();
    }
};

#endif
