#include <iostream>
#include <fstream>
#include <string>

int main(int argc, char *argv[])
{
    // Corrected to 5 (Program name + 4 data points)
    if (argc != 5)
    {
        std::cout << "Usage: ./tracker <type> <category> <amount> <date>\n";
        return 1;
    }

    std::ofstream file("backend/data/expenses.csv", std::ios::app);
    file << argv[1] << "," << argv[2] << "," << argv[3] << "," << argv[4] << "\n";
    file.close();

    std::cout << "✅ Entry added via C++\n";
    return 0;
}